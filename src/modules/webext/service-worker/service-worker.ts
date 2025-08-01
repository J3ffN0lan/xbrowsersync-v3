/**
 * Manifest V3 Service Worker for xBrowserSync
 * Replaces the AngularJS-based background page system
 */

import browser from 'webextension-polyfill';
import { ServiceContainerV3 } from '../../shared/services-v3/service-container';
import { LogServiceV3 } from '../../shared/services-v3/log.service';
import { StoreServiceV3 } from '../../shared/services-v3/store.service';
import { SettingsServiceV3 } from '../../shared/services-v3/settings.service';
import { PlatformServiceV3 } from '../../shared/services-v3/platform.service';
import { UtilityServiceV3 } from '../../shared/services-v3/utility.service';
import { MessageCommand } from '../../shared/global-shared.enum';
import Globals from '../../shared/global-shared.constants';

// Core service worker functionality
class XBrowserSyncServiceWorker {
  private serviceContainer = ServiceContainerV3.getInstance();
  private notificationClickHandlers: Array<{ id: string; eventHandler: () => void }> = [];

  async initialize(): Promise<void> {
    if (this.serviceContainer.isInitialized()) {
      return;
    }

    console.log('🚀 xBrowserSync V3 service worker initializing...');
    
    try {
      // Initialize all services using the service container
      await this.serviceContainer.initializeServices();
      
      // Set up event listeners
      this.setupEventListeners();
      
      const logService = this.serviceContainer.getService<LogServiceV3>('log');
      await logService.logInfo('✅ xBrowserSync V3 service worker initialized successfully');
      
      console.log('✅ xBrowserSync V3 service worker ready');
    } catch (error) {
      console.error('❌ Failed to initialize service worker:', error);
      throw error;
    }
  }

  private setupEventListeners(): void {
    // Runtime events
    browser.runtime.onInstalled.addListener(this.onInstalled.bind(this));
    browser.runtime.onStartup.addListener(this.onStartup.bind(this));
    browser.runtime.onMessage.addListener(this.onMessage.bind(this));

    // Alarm events
    browser.alarms.onAlarm.addListener(this.onAlarm.bind(this));

    // Notification events
    browser.notifications.onClicked.addListener(this.onNotificationClicked.bind(this));
    browser.notifications.onClosed.addListener(this.onNotificationClosed.bind(this));
  }

  private async onInstalled(details: browser.Runtime.OnInstalledDetailsType): Promise<void> {
    const logService = this.serviceContainer.getService<LogServiceV3>('log');
    
    if (details.reason === 'install') {
      await logService.logInfo('Extension installed, running first-time setup');
      await this.installExtension();
    } else if (details.reason === 'update') {
      await logService.logInfo('Extension updated');
    }
    
    await this.startup();
  }

  private async onStartup(): Promise<void> {
    const logService = this.serviceContainer.getService<LogServiceV3>('log');
    await logService.logInfo('Extension startup');
    await this.startup();
  }

  private async onMessage(
    message: any,
    sender: browser.Runtime.MessageSender,
    sendResponse: (response?: any) => void
  ): Promise<any> {
    // Handle messages from popup/content scripts
    const logService = this.serviceContainer.getService<LogServiceV3>('log');
    await logService.logInfo(`Received message: ${message.command}`);

    try {
      switch (message.command) {
        case MessageCommand.SyncBookmarks:
          return await this.handleSyncBookmarks(message);
        case MessageCommand.RestoreBookmarks:
          return await this.handleRestoreBookmarks(message);
        case MessageCommand.GetCurrentSync:
          return await this.handleGetCurrentSync();
        case MessageCommand.GetSyncQueueLength:
          return await this.handleGetSyncQueueLength();
        case MessageCommand.DisableSync:
          return await this.handleDisableSync();
        case MessageCommand.DownloadFile:
          return await this.handleDownloadFile(message);
        case MessageCommand.EnableEventListeners:
          return await this.handleEnableEventListeners();
        case MessageCommand.DisableEventListeners:
          return await this.handleDisableEventListeners();
        case MessageCommand.EnableAutoBackUp:
          return await this.handleEnableAutoBackUp(message);
        case MessageCommand.DisableAutoBackUp:
          return await this.handleDisableAutoBackUp();
        default:
          throw new Error(`Unknown command: ${message.command}`);
      }
    } catch (error) {
      await logService.logError(error as Error, `Error handling message ${message.command}`);
      throw error;
    }
  }

  private async onAlarm(alarm: browser.Alarms.Alarm): Promise<void> {
    const logService = this.serviceContainer.getService<LogServiceV3>('log');
    await logService.logInfo(`Alarm triggered: ${alarm.name}`);

    switch (alarm.name) {
      case Globals.Alarms.AutoBackUp.Name:
        await this.handleAutoBackUp();
        break;
      case Globals.Alarms.SyncUpdatesCheck.Name:
        await this.handleSyncUpdatesCheck();
        break;
      default:
        await logService.logWarning(`Unknown alarm: ${alarm.name}`);
    }
  }

  private onNotificationClicked(notificationId: string): void {
    const handler = this.notificationClickHandlers.find(h => h.id === notificationId);
    if (handler) {
      handler.eventHandler();
      browser.notifications.clear(notificationId);
    }
  }

  private onNotificationClosed(notificationId: string): void {
    const index = this.notificationClickHandlers.findIndex(h => h.id === notificationId);
    if (index >= 0) {
      this.notificationClickHandlers.splice(index, 1);
    }
  }

  private async installExtension(): Promise<void> {
    // Initialize storage and set defaults
    const storeService = this.serviceContainer.getService<StoreServiceV3>('store');
    const bookmarkService = this.serviceContainer.getService('bookmark');
    const platformService = this.serviceContainer.getService<PlatformServiceV3>('platform');
    const upgradeService = this.serviceContainer.getService('upgrade');
    const logService = this.serviceContainer.getService<LogServiceV3>('log');

    try {
      // Storage is already initialized by the service container
      
      // Set installation-specific defaults
      await Promise.all([
        storeService.set('displayOtherSyncsWarning', true),
        storeService.set('displayPermissions', true),
        storeService.set('syncBookmarksToolbar', true)
      ]);

      // Create install backup
      const bookmarks = await bookmarkService.getNativeBookmarksAsBookmarks();
      const backup = {
        bookmarks,
        date: new Date().toISOString()
      };
      await storeService.set('installBackup', JSON.stringify(backup));

      // Set initial upgrade version
      const currentVersion = await platformService.getAppVersion();
      await upgradeService.setLastUpgradeVersion(currentVersion);
      
      await logService.logInfo(`Installed ${currentVersion}`);
    } catch (error) {
      await logService.logError(error as Error, 'Error during installation');
      throw error;
    }
  }

  private async startup(): Promise<void> {
    const logService = this.serviceContainer.getService<LogServiceV3>('log');
    const platformService = this.serviceContainer.getService<PlatformServiceV3>('platform');
    const upgradeService = this.serviceContainer.getService('upgrade');
    const settingsService = this.serviceContainer.getService<SettingsServiceV3>('settings');
    const utilityService = this.serviceContainer.getService<UtilityServiceV3>('utility');
    const syncService = this.serviceContainer.getService('sync');
    const telemetryService = this.serviceContainer.getService('telemetry');

    await logService.logInfo('Starting up service worker');

    try {
      // Check for upgrades
      const appVersion = await platformService.getAppVersion();
      const upgradeRequired = await upgradeService.checkIfUpgradeRequired(appVersion);
      
      if (upgradeRequired) {
        await this.upgradeExtension();
      }

      // Load settings
      const [checkForAppUpdates, telemetryEnabled, syncEnabled] = await Promise.all([
        settingsService.checkForAppUpdates(),
        settingsService.telemetryEnabled(),
        utilityService.isSyncEnabled()
      ]);

      // Update browser action icon
      await platformService.refreshNativeInterface(syncEnabled);

      // Schedule update checks
      if (checkForAppUpdates) {
        setTimeout(() => this.checkForNewVersion(), 5000);
      }

      // Enable sync if configured
      if (syncEnabled) {
        await syncService.enableSync();
        setTimeout(() => this.checkForSyncUpdatesOnStartup(), 3000);

        if (telemetryEnabled) {
          setTimeout(() => telemetryService.submitTelemetry(), 4000);
        }
      }
    } catch (error) {
      await logService.logError(error as Error, 'Error during startup');
    }
  }

  // Message handlers (simplified versions of the Angular service methods)
  private async handleSyncBookmarks(message: any): Promise<void> {
    const syncService = this.serviceContainer.getService('sync');
    if (message.sync) {
      return await syncService.queueSync(message.sync, message.runSync);
    }
    return await syncService.executeSync();
  }

  private async handleRestoreBookmarks(message: any): Promise<void> {
    const syncService = this.serviceContainer.getService('sync');
    return await syncService.queueSync(message.sync);
  }

  private async handleGetCurrentSync(): Promise<any> {
    const syncService = this.serviceContainer.getService('sync');
    return syncService.getCurrentSync();
  }

  private async handleGetSyncQueueLength(): Promise<number> {
    const syncService = this.serviceContainer.getService('sync');
    return syncService.getSyncQueueLength() || 0;
  }

  private async handleDisableSync(): Promise<void> {
    const syncService = this.serviceContainer.getService('sync');
    return await syncService.disableSync();
  }

  private async handleDownloadFile(message: any): Promise<string | void> {
    // Implement file download functionality
    const { filename, textContents, displaySaveDialog = true } = message;
    
    if (!filename || !textContents) {
      throw new Error('Missing filename or contents');
    }

    const file = new Blob([textContents], { type: 'text/plain' });
    const url = URL.createObjectURL(file);
    
    try {
      const downloadId = await browser.downloads.download({
        filename,
        saveAs: displaySaveDialog,
        url
      });

      return new Promise((resolve, reject) => {
        const onChangedHandler = (delta: browser.Downloads.OnChangedDownloadDeltaType) => {
          if (delta.state?.current === 'complete') {
            URL.revokeObjectURL(url);
            browser.downloads.onChanged.removeListener(onChangedHandler);
            resolve(filename);
          } else if (delta.state?.current === 'interrupted') {
            URL.revokeObjectURL(url);
            browser.downloads.onChanged.removeListener(onChangedHandler);
            if (delta.error?.current === 'USER_CANCELED') {
              resolve();
            } else {
              reject(new Error('Download failed'));
            }
          }
        };
        browser.downloads.onChanged.addListener(onChangedHandler);
      });
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }

  private async handleEnableEventListeners(): Promise<void> {
    const bookmarkService = this.serviceContainer.getService('bookmark');
    return await bookmarkService.enableEventListeners();
  }

  private async handleDisableEventListeners(): Promise<void> {
    const bookmarkService = this.serviceContainer.getService('bookmark');
    return await bookmarkService.disableEventListeners();
  }

  private async handleEnableAutoBackUp(message: any): Promise<void> {
    const { schedule } = message;
    
    // Calculate alarm timing
    const now = new Date();
    const runTime = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      parseInt(schedule.autoBackUpHour, 10),
      parseInt(schedule.autoBackUpMinute, 10)
    );
    
    if (runTime < now) {
      runTime.setDate(now.getDate() + 1);
    }
    
    const delayInMinutes = Math.round((runTime.getTime() - now.getTime()) / 1000 / 60);
    
    let periodInMinutes;
    switch (schedule.autoBackUpUnit) {
      case 'week':
        periodInMinutes = 60 * 24 * 7;
        break;
      case 'month':
        periodInMinutes = 60 * 24 * (365 / 12);
        break;
      case 'day':
      default:
        periodInMinutes = 60 * 24;
    }
    periodInMinutes *= parseInt(schedule.autoBackUpNumber, 10);

    await browser.alarms.clear(Globals.Alarms.AutoBackUp.Name);
    await browser.alarms.create(Globals.Alarms.AutoBackUp.Name, {
      delayInMinutes,
      periodInMinutes
    });
  }

  private async handleDisableAutoBackUp(): Promise<void> {
    await browser.alarms.clear(Globals.Alarms.AutoBackUp.Name);
  }

  private async handleAutoBackUp(): Promise<void> {
    const backupRestoreService = this.serviceContainer.getService('backupRestore');
    await backupRestoreService.runAutoBackUp();
  }

  private async handleSyncUpdatesCheck(): Promise<void> {
    await this.checkForSyncUpdates();
  }

  private async checkForNewVersion(): Promise<void> {
    const platformService = this.serviceContainer.getService<PlatformServiceV3>('platform');
    const utilityService = this.serviceContainer.getService<UtilityServiceV3>('utility');
    
    const appVersion = await platformService.getAppVersion();
    const newVersion = await utilityService.checkForNewVersion(appVersion);
    
    if (newVersion) {
      await this.displayAlert({
        title: 'App Update Available',
        message: `Version v${newVersion} is now available!`
      }, `${Globals.ReleaseNotesUrlStem}${newVersion}`);
    }
  }

  private async checkForSyncUpdates(): Promise<void> {
    const syncService = this.serviceContainer.getService('sync');
    const currentSync = syncService.getCurrentSync();
    
    if (currentSync) {
      return;
    }

    try {
      await syncService.executeSync();
    } catch (error) {
      const networkService = this.serviceContainer.getService('network');
      if (!networkService.isNetworkConnectionError(error)) {
        throw error;
      }
    }
  }

  private async checkForSyncUpdatesOnStartup(): Promise<void> {
    const utilityService = this.serviceContainer.getService<UtilityServiceV3>('utility');
    const syncEnabled = await utilityService.isSyncEnabled();
    
    if (!syncEnabled) {
      return;
    }

    try {
      await this.checkForSyncUpdates();
    } catch (error) {
      const networkService = this.serviceContainer.getService('network');
      if (networkService.isNetworkConnectionError(error)) {
        // Retry once after 5 seconds
        setTimeout(async () => {
          const stillSyncEnabled = await utilityService.isSyncEnabled();
          if (stillSyncEnabled) {
            await this.checkForSyncUpdates();
          }
        }, 5000);
      } else {
        throw error;
      }
    }
  }

  private async displayAlert(alert: { title: string; message: string }, url?: string): Promise<void> {
    const utilityService = this.serviceContainer.getService<UtilityServiceV3>('utility');
    const platformService = this.serviceContainer.getService<PlatformServiceV3>('platform');
    
    const options: browser.Notifications.CreateNotificationOptions = {
      iconUrl: `${Globals.PathToAssets}/notification.svg`,
      message: alert.message,
      title: alert.title,
      type: 'basic'
    };

    const notificationId = await browser.notifications.create(utilityService.getUniqueishId(), options);
    
    if (url) {
      this.notificationClickHandlers.push({
        id: notificationId,
        eventHandler: () => platformService.openUrl(url)
      });
    }
  }

  private async upgradeExtension(): Promise<void> {
    const platformService = this.serviceContainer.getService<PlatformServiceV3>('platform');
    const upgradeService = this.serviceContainer.getService('upgrade');
    const storeService = this.serviceContainer.getService<StoreServiceV3>('store');
    
    const appVersion = await platformService.getAppVersion();
    await upgradeService.upgrade(appVersion);
    
    const appVersionName = await platformService.getAppVersionName();
    await this.displayAlert({
      title: `Updated to v${appVersionName}`,
      message: 'xBrowserSync has been updated!'
    }, `${Globals.ReleaseNotesUrlStem}${appVersionName}`);
    
    await storeService.set('displayUpdated', true);
  }
}


// Initialize the service worker
const serviceWorker = new XBrowserSyncServiceWorker();

// Service worker event listeners
self.addEventListener('install', (event: ExtendableEvent) => {
  console.log('Service worker installing...');
  event.waitUntil(serviceWorker.initialize());
});

self.addEventListener('activate', (event: ExtendableEvent) => {
  console.log('Service worker activating...');
  event.waitUntil(
    serviceWorker.initialize().then(() => {
      // Take control of all clients immediately
      return (self as any).clients.claim();
    })
  );
});

// Keep service worker alive and handle incoming messages
self.addEventListener('message', (event: ExtendableMessageEvent) => {
  console.log('Service worker received message:', event.data);
  
  if (event.data?.type === 'KEEP_ALIVE') {
    event.ports[0]?.postMessage('ACK');
  }
});

// Export for potential testing/debugging
export default XBrowserSyncServiceWorker;