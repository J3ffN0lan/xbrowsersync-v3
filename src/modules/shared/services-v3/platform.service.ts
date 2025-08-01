/**
 * Manifest V3 PlatformService Implementation
 * Angular-free platform service for Chrome extensions
 */

import browser from 'webextension-polyfill';
import { IPlatformService, ILogService } from '../interfaces/service-interfaces';
import { PlatformInfo, WebpageMetadata, I18nObject } from '../global-shared.interface';
import { BrowserName, MessageCommand, PlatformType } from '../global-shared.enum';
import { SyncType } from '../sync/sync.enum';
import { Sync } from '../sync/sync.interface';
import Globals from '../global-shared.constants';

export class PlatformServiceV3 implements IPlatformService {
  platformName = PlatformType.Chromium;
  
  private logService: ILogService | null = null;
  private refreshInterfaceTimeout: ReturnType<typeof setTimeout> | null = null;
  private contentScriptUrl = 'assets/webpage-metadata-collecter.js';
  private optionalPermissions = {
    origins: ['http://*/', 'https://*/']
  };

  // Load strings - in a real implementation, this would be loaded from the extension's i18n system
  private Strings = {
    App: {
      Title: { key: 'App_Title', default: 'xBrowserSync' }
    },
    Tooltip: {
      Syncing: { key: 'Tooltip_Syncing', default: 'Syncing' },
      Synced: { key: 'Tooltip_Synced', default: 'Synced' },
      NotSynced: { key: 'Tooltip_NotSynced', default: 'Not Synced' }
    }
  };

  constructor(logService?: ILogService) {
    this.logService = logService || null;
  }

  setLogService(logService: ILogService): void {
    this.logService = logService;
  }

  // Browser information methods
  async getAppVersion(): Promise<string> {
    const manifest = browser.runtime.getManifest();
    return this.getSemVerAlignedVersion(manifest.version);
  }

  async getAppVersionName(): Promise<string> {
    const manifest = browser.runtime.getManifest() as any;
    return manifest.version_name || manifest.version;
  }

  async getCurrentLocale(): Promise<string> {
    return browser.i18n.getUILanguage();
  }

  async getCurrentUrl(): Promise<string> {
    try {
      const tabs = await browser.tabs.query({ currentWindow: true, active: true });
      const activeTab = tabs[0];
      return activeTab?.url || '';
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to get current URL');
      return '';
    }
  }

  getPlatformInfo(): PlatformInfo {
    // In service worker context, we have limited access to browser detection
    // We'll use basic user agent parsing
    const userAgent = navigator.userAgent;
    let browser = 'chrome';
    let browserVersion = '';
    
    if (userAgent.includes('Edg/')) {
      browser = 'edge';
      const match = userAgent.match(/Edg\/(\d+\.\d+)/);
      browserVersion = match ? match[1] : '';
    } else if (userAgent.includes('Chrome/')) {
      browser = 'chrome';
      const match = userAgent.match(/Chrome\/(\d+\.\d+)/);
      browserVersion = match ? match[1] : '';
    } else if (userAgent.includes('Firefox/')) {
      browser = 'firefox';
      const match = userAgent.match(/Firefox\/(\d+\.\d+)/);
      browserVersion = match ? match[1] : '';
    }

    return {
      browser,
      browserVersion,
      device: this.getDeviceInfo()
    };
  }

  // UI management methods
  async refreshNativeInterface(syncEnabled?: boolean, syncType?: SyncType): Promise<void> {
    try {
      let iconPath: string;
      let newTitle = this.getI18nString(this.Strings.App.Title);
      const syncingTitle = ` (${this.getI18nString(this.Strings.Tooltip.Syncing)})`;
      const syncedTitle = ` (${this.getI18nString(this.Strings.Tooltip.Synced)})`;
      const notSyncedTitle = ` (${this.getI18nString(this.Strings.Tooltip.NotSynced)})`;

      // Clear existing timeout
      if (this.refreshInterfaceTimeout) {
        clearTimeout(this.refreshInterfaceTimeout);
        this.refreshInterfaceTimeout = null;
      }

      // Determine icon and title based on sync status
      if (syncType) {
        iconPath = syncType === SyncType.Local
          ? `${Globals.PathToAssets}/downloading.png`
          : `${Globals.PathToAssets}/uploading.png`;
        newTitle += syncingTitle;
      } else if (syncEnabled) {
        iconPath = `${Globals.PathToAssets}/synced.png`;
        newTitle += syncedTitle;
      } else {
        iconPath = `${Globals.PathToAssets}/notsynced.png`;
        newTitle += notSyncedTitle;
      }

      // Get current title to avoid unnecessary updates
      const currentAction = await browser.action.getTitle({});
      
      // Don't update if title hasn't changed
      if (newTitle === currentAction) {
        return;
      }

      // Set a delay if finished syncing to prevent flickering
      if (currentAction.includes(syncingTitle) && newTitle.includes(syncedTitle)) {
        this.refreshInterfaceTimeout = setTimeout(async () => {
          await browser.action.setIcon({ path: iconPath });
          await browser.action.setTitle({ title: newTitle });
        }, 350);
      } else {
        await Promise.all([
          browser.action.setIcon({ path: iconPath }),
          browser.action.setTitle({ title: newTitle })
        ]);
      }
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to refresh native interface');
    }
  }

  getI18nString(i18nObj: I18nObject): string {
    let platformName = this.platformName.toString();
    
    // Handle browser-specific strings for Chromium platform
    if (platformName === PlatformType.Chromium) {
      const browserName = this.getBrowserName();
      platformName = browserName !== BrowserName.Chrome ? browserName : platformName;
    }

    // Try to get platform-specific string, fallback to default
    let i18nStr: string;
    try {
      if (Object.keys(i18nObj).includes(platformName)) {
        i18nStr = browser.i18n.getMessage(`${i18nObj.key}_${platformName}`);
      } else {
        i18nStr = browser.i18n.getMessage(`${i18nObj.key}_Default`);
      }

      // If browser.i18n doesn't have the string, use the object's default value
      if (!i18nStr) {
        i18nStr = i18nObj.default;
      }
    } catch (error) {
      // Fallback to default value if i18n lookup fails
      i18nStr = i18nObj.default;
    }

    return i18nStr || i18nObj.default;
  }

  // Navigation methods
  openUrl(url: string): void {
    const openInNewTab = async (urlToOpen?: string) => {
      const createProperties: browser.Tabs.CreateCreatePropertiesType = {};
      if (urlToOpen) {
        createProperties.url = urlToOpen;
      }
      await browser.tabs.create(createProperties);
      // Note: window.close() won't work in service worker context
    };

    // Check if URL is supported
    if (!this.urlIsSupported(url)) {
      this.logService?.logInfo(`Attempted to navigate to unsupported url: ${url}`);
      openInNewTab();
      return;
    }

    browser.tabs.query({ currentWindow: true, active: true })
      .then(async (tabs) => {
        const activeTab = tabs[0];
        // Open in current tab if it's a new tab, otherwise create new tab
        if (activeTab && activeTab.url && activeTab.url.startsWith(this.getNewTabUrl())) {
          await browser.tabs.update(activeTab.id, { url });
        } else {
          await openInNewTab(url);
        }
      })
      .catch(() => openInNewTab());
  }

  getNewTabUrl(): string {
    const browserName = this.getBrowserName();
    switch (browserName) {
      case BrowserName.Edge:
        return 'edge://newtab/';
      default:
        return 'chrome://newtab/';
    }
  }

  urlIsNativeConfigPage(url?: string): boolean {
    return /(chrome|edge):\/\//i.test(url || '');
  }

  urlIsSupported(url: string): boolean {
    return /^[\w-]+:/i.test(url || '');
  }

  // Page metadata methods
  async getPageMetadata(getFullMetadata = true, pageUrl?: string): Promise<WebpageMetadata> {
    try {
      const tabs = await browser.tabs.query({ active: true, currentWindow: true });
      const activeTab = tabs[0];
      
      if (!activeTab) {
        throw new Error('No active tab found');
      }

      // Default metadata from tab info
      let metadata: WebpageMetadata = {
        title: activeTab.title,
        url: activeTab.url
      };

      // Don't get full metadata for native config pages
      if (getFullMetadata) {
        getFullMetadata = !this.urlIsNativeConfigPage(activeTab.url);
      }

      if (!getFullMetadata) {
        return metadata;
      }

      try {
        // Execute content script to get full metadata
        await browser.scripting.executeScript({
          target: { tabId: activeTab.id! },
          files: [this.contentScriptUrl]
        });

        const results = await browser.scripting.executeScript({
          target: { tabId: activeTab.id! },
          func: () => {
            // This function will be stringified and executed in the content script context
            return (window as any).WebpageMetadataCollecter?.CollectMetadata();
          }
        });

        if (results && results[0] && results[0].result) {
          metadata = { ...metadata, ...results[0].result };
        }
      } catch (scriptError) {
        await this.logService?.logWarning(`Failed to get metadata: ${scriptError}`);
      }

      // Ensure we have at least basic metadata
      metadata.title = metadata.title || activeTab.title;
      metadata.url = metadata.url || activeTab.url;
      
      return metadata;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to get page metadata');
      return { title: '', url: '' };
    }
  }

  // Permissions methods
  async checkOptionalNativePermissions(): Promise<boolean> {
    try {
      return await browser.permissions.contains(this.optionalPermissions);
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to check optional permissions');
      return false;
    }
  }

  // File operations
  async downloadFile(filename: string, textContents: string, displaySaveDialog = true): Promise<string | void> {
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
          if (delta.id !== downloadId) return;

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

  // Sync operations (these will send messages to the service worker)
  async queueSync(sync?: Sync, command = MessageCommand.SyncBookmarks, runSync = true): Promise<void> {
    // In service worker context, we would handle this directly
    // For now, this is a placeholder that would integrate with the sync service
    await this.logService?.logInfo(`Queue sync called: ${command}`);
  }

  async queueLocalResync(): Promise<void> {
    await this.queueSync({ type: SyncType.Local } as Sync);
    await this.logService?.logInfo('Local sync data refreshed');
  }

  async disableSync(): Promise<any> {
    // This would integrate with the sync service
    await this.logService?.logInfo('Disable sync called');
  }

  // Event listeners
  async enableNativeEventListeners(): Promise<void> {
    // This would enable bookmark change listeners
    await this.logService?.logInfo('Enable native event listeners called');
  }

  async disableNativeEventListeners(): Promise<void> {
    // This would disable bookmark change listeners
    await this.logService?.logInfo('Disable native event listeners called');
  }

  // Update checks
  async startSyncUpdateChecks(): Promise<void> {
    try {
      await browser.alarms.clear(Globals.Alarms.SyncUpdatesCheck.Name);
      await browser.alarms.create(Globals.Alarms.SyncUpdatesCheck.Name, {
        periodInMinutes: Globals.Alarms.SyncUpdatesCheck.Period
      });
      await this.logService?.logInfo('Sync update checks enabled');
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to start sync update checks');
      throw error;
    }
  }

  async stopSyncUpdateChecks(): Promise<void> {
    try {
      await browser.alarms.clear(Globals.Alarms.SyncUpdatesCheck.Name);
      await this.logService?.logInfo('Sync update checks disabled');
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to stop sync update checks');
    }
  }

  // Utility methods
  private getBrowserName(): string {
    const userAgent = navigator.userAgent;
    if (userAgent.includes('Edg/')) {
      return BrowserName.Edge;
    }
    // Default to Chrome for Chromium-based browsers
    return BrowserName.Chrome;
  }

  private getSemVerAlignedVersion(version: string): string {
    // Ensure version follows semantic versioning format
    const parts = version.split('.');
    while (parts.length < 3) {
      parts.push('0');
    }
    return parts.slice(0, 3).join('.');
  }

  private getDeviceInfo(): string {
    // Basic device detection in service worker context
    const userAgent = navigator.userAgent;
    if (userAgent.includes('Windows')) return 'Windows';
    if (userAgent.includes('Macintosh')) return 'macOS';
    if (userAgent.includes('Linux')) return 'Linux';
    if (userAgent.includes('Android')) return 'Android';
    if (userAgent.includes('iPhone') || userAgent.includes('iPad')) return 'iOS';
    return 'Unknown';
  }
}