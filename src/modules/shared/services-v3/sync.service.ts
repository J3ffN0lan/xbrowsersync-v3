/**
 * Manifest V3 SyncService Implementation
 * Angular-free sync service for bookmark synchronization
 */

import { ISyncService, IStoreService, ILogService, IUtilityService, INetworkService, IPlatformService } from '../interfaces/service-interfaces';
import { Sync, ProcessSyncResult, RemovedSync } from '../sync/sync.interface';
import { SyncType } from '../sync/sync.enum';
import { StoreKey } from '../store/store.enum';
import { ApiSyncInfo } from '../api/api.interface';
import { Bookmark } from '../bookmark/bookmark.interface';
import {
  BaseError,
  BookmarkMappingNotFoundError,
  BookmarkNotFoundError,
  ContainerChangedError,
  DataOutOfSyncError,
  FailedCreateNativeBookmarksError,
  FailedGetNativeBookmarksError,
  FailedRemoveNativeBookmarksError,
  IncompleteSyncInfoError,
  NativeBookmarkNotFoundError,
  SyncDisabledError,
  SyncFailedError,
  SyncNotFoundError,
  SyncUncommittedError,
  SyncVersionNotSupportedError,
  TooManyRequestsError
} from '../errors/errors';

export class SyncServiceV3 implements ISyncService {
  private storeService: IStoreService | null = null;
  private logService: ILogService | null = null;
  private utilityService: IUtilityService | null = null;
  private networkService: INetworkService | null = null;
  private platformService: IPlatformService | null = null;
  
  // Current sync being processed
  private currentSync: Sync | null = null;
  
  // Queue of syncs to be processed
  private syncQueue: Sync[] = [];
  
  // Sync providers (will be injected later)
  private providers: any[] = [];

  constructor(
    storeService?: IStoreService,
    logService?: ILogService,
    utilityService?: IUtilityService,
    networkService?: INetworkService,
    platformService?: IPlatformService
  ) {
    this.storeService = storeService || null;
    this.logService = logService || null;
    this.utilityService = utilityService || null;
    this.networkService = networkService || null;
    this.platformService = platformService || null;
  }

  // Service injection methods
  setStoreService(storeService: IStoreService): void {
    this.storeService = storeService;
  }

  setLogService(logService: ILogService): void {
    this.logService = logService;
  }

  setUtilityService(utilityService: IUtilityService): void {
    this.utilityService = utilityService;
  }

  setNetworkService(networkService: INetworkService): void {
    this.networkService = networkService;
  }

  setPlatformService(platformService: IPlatformService): void {
    this.platformService = platformService;
  }

  setSyncProviders(providers: any[]): void {
    this.providers = providers;
  }

  // ISyncService implementation
  async enableSync(): Promise<void> {
    if (!this.storeService || !this.platformService) {
      throw new Error('Required services not available');
    }

    try {
      // Remove any removed sync flag, enable sync, and start update checks
      await Promise.all([
        this.storeService.remove(StoreKey.RemovedSync),
        this.storeService.set(StoreKey.SyncEnabled, true),
        this.platformService.startSyncUpdateChecks()
      ]);

      // Enable syncing for registered providers
      await Promise.all(this.providers.map(provider => provider.enable()));

      // Update native interface
      await this.platformService.refreshNativeInterface(true);

      await this.logService?.logInfo('Sync enabled');
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to enable sync');
      throw error;
    }
  }

  async disableSync(): Promise<void> {
    if (!this.storeService || !this.platformService || !this.utilityService) {
      throw new Error('Required services not available');
    }

    try {
      const syncEnabled = await this.utilityService.isSyncEnabled();
      if (!syncEnabled) {
        return;
      }

      // Stop sync update checks and clear cached data
      await this.platformService.stopSyncUpdateChecks();

      // Get sync info and remove password for security
      const syncInfo = await this.storeService.get<ApiSyncInfo>(StoreKey.SyncInfo);
      if (syncInfo) {
        const { password, ...syncInfoNoPassword } = syncInfo;
        await this.storeService.set(StoreKey.SyncInfo, syncInfoNoPassword);
      }

      // Clear sync-related data
      await Promise.all([
        this.storeService.remove(StoreKey.LastUpdated),
        this.storeService.set(StoreKey.SyncEnabled, false)
      ]);

      // Disable syncing for registered providers
      await Promise.all(this.providers.map(provider => provider.disable()));

      // Clear sync queue
      this.syncQueue = [];

      // Update native interface
      await this.showInterfaceAsSyncing();
      await this.platformService.refreshNativeInterface();

      await this.logService?.logInfo('Sync disabled');
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to disable sync');
      throw error;
    }
  }

  async executeSync(): Promise<void> {
    if (!this.utilityService) {
      throw new Error('Utility service not available');
    }

    try {
      // Check if sync enabled before running sync
      const syncEnabled = await this.utilityService.isSyncEnabled();
      if (!syncEnabled) {
        throw new SyncDisabledError();
      }

      // Get available updates if there are no queued syncs
      if (this.syncQueue.length === 0) {
        try {
          const updatesAvailable = await this.checkForUpdates();
          if (updatesAvailable) {
            await this.queueSync({
              type: SyncType.Local
            });
          }
        } catch (error) {
          // Continue with sync processing even if update check fails
          await this.logService?.logWarning('Update check failed, proceeding with sync');
        }
      }

      // Process the sync queue
      await this.processSyncQueue();
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to execute sync');
      throw error;
    }
  }

  async queueSync(sync: Sync, runSync = true): Promise<void> {
    if (!this.utilityService) {
      throw new Error('Utility service not available');
    }

    try {
      const syncEnabled = await this.utilityService.isSyncEnabled();

      // If new sync ensure sync queue is clear
      if (!syncEnabled) {
        this.syncQueue = [];
      }

      if (sync) {
        // If sync is type cancel, clear queue first
        if (sync.type === SyncType.Cancel) {
          this.syncQueue = [];
        }

        // Add sync to queue
        sync.uniqueId = sync.uniqueId ?? this.utilityService.getUniqueishId();
        this.syncQueue.push(sync);
        
        await this.logService?.logInfo(`Sync ${sync.uniqueId} (${sync.type}) queued`);
      }

      // Run sync if requested
      if (runSync) {
        // Use setTimeout equivalent to defer processing
        setTimeout(() => {
          this.processSyncQueue().catch(error => {
            this.logService?.logError(error, 'Failed to process sync queue');
          });
        }, 0);
      }

      // Enable sync if required for certain sync types
      if (!syncEnabled && (
        (sync.type === SyncType.Local && !sync.bookmarks) ||
        sync.type === SyncType.Remote ||
        sync.type === SyncType.Upgrade
      )) {
        await this.enableSync();
        await this.logService?.logInfo('Sync enabled');
      }
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to queue sync');
      throw error;
    }
  }

  getCurrentSync(): Sync | null {
    return this.currentSync;
  }

  getSyncQueueLength(): number {
    return this.syncQueue.length;
  }

  // Private helper methods
  private async checkForUpdates(isBackgroundSync = false, outputToLog = true): Promise<boolean> {
    if (!this.storeService || !this.utilityService) {
      throw new Error('Required services not available');
    }

    try {
      // Get last updated date from cache
      const storedLastUpdated = await this.storeService.get<string>(StoreKey.LastUpdated);
      const storedLastUpdatedDate = new Date(storedLastUpdated);

      // This would normally call API service - for now we'll simulate
      // In full implementation, this would use the API service to check for updates
      // const apiService = await this.getApiService();
      // const response = await apiService.getBookmarksLastUpdated(isBackgroundSync);
      
      // For now, return false (no updates) as we don't have API service yet
      return false;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to check for updates');
      return false;
    }
  }

  private async processSyncQueue(isBackgroundSync = false): Promise<void> {
    if (!this.utilityService || !this.platformService) {
      throw new Error('Required services not available');
    }

    // If a sync is in progress or queue is empty, return
    if (this.currentSync || this.syncQueue.length === 0) {
      return;
    }

    let cancel = false;
    let processedBookmarksData: Bookmark[] | undefined;
    let updateRemote = false;
    let updateSyncVersion = false;

    try {
      // Disable automatic updates whilst processing syncs
      const syncEnabled = await this.utilityService.isSyncEnabled();
      if (syncEnabled) {
        await this.platformService.stopSyncUpdateChecks();
      }

      // Process sync queue
      while (this.syncQueue.length > 0) {
        // Get first sync in the queue
        this.currentSync = this.syncQueue.shift()!;
        
        await this.logService?.logInfo(
          `Processing sync ${this.currentSync.uniqueId}${isBackgroundSync ? ' in background' : ''} (${this.syncQueue.length} waiting in queue)`
        );

        // Enable syncing flag
        await this.showInterfaceAsSyncing(this.currentSync.type);

        try {
          // Process here if this is a cancel
          if (this.currentSync.type === SyncType.Cancel) {
            await this.cancelSync();
            cancel = true;
            break;
          }

          // Set update sync version flag if upgrading
          if (this.currentSync.type === SyncType.Upgrade) {
            updateSyncVersion = true;
          }

          // Set sync bookmarks to last processed result if applicable
          if (!this.currentSync.bookmarks && processedBookmarksData) {
            this.currentSync.bookmarks = processedBookmarksData;
          }

          // Process sync for each registered provider
          const processSyncResults = await Promise.all(
            this.providers.map(provider => provider.processSync(this.currentSync))
          );

          // Extract resultant data from process results
          processSyncResults.forEach((result) => {
            if (result.data) {
              processedBookmarksData = result.data;
            }
          });

          // Determine whether to proceed with remote update
          updateRemote = processSyncResults.reduce((prev, current) => {
            return current.updateRemote ? prev : prev && current.updateRemote;
          }, true);

          // Reset syncing flag
          await this.showInterfaceAsSyncing();

        } catch (error) {
          await this.handleFailedSync(this.currentSync, error as Error, isBackgroundSync);
          break;
        }
      }

      // If sync was cancelled stop here
      if (cancel) {
        return;
      }

      // Update remote bookmarks if required and we have processed data
      if (updateRemote && processedBookmarksData) {
        await this.logService?.logInfo('Updating remote bookmarks');
        // In full implementation, this would encrypt data and update remote
        // For now, we'll just log the action
      } else {
        await this.logService?.logInfo('No changes made, skipping remote update.');
      }

    } catch (error) {
      if (this.currentSync) {
        await this.handleFailedSync(this.currentSync, error as Error, isBackgroundSync);
      } else {
        await this.logService?.logError(error as Error, 'Failed to process sync queue');
        throw error;
      }
    } finally {
      // Clear current sync
      this.currentSync = null;

      // Start auto updates if sync enabled
      const syncEnabled = await this.utilityService.isSyncEnabled();
      if (syncEnabled) {
        await this.platformService.startSyncUpdateChecks();
      }
    }
  }

  private async handleFailedSync(failedSync: Sync, error: Error, isBackgroundSync = false): Promise<void> {
    if (!this.utilityService || !this.networkService) {
      throw error;
    }

    let syncError = error;

    try {
      // If connection failed and sync is a change, swallow error and place failed sync back on the queue
      if (this.networkService.isNetworkConnectionError(error) && failedSync.type !== SyncType.Local) {
        this.syncQueue.unshift(failedSync);
        if (!isBackgroundSync) {
          await this.logService?.logWarning('No connection, changes re-queued for syncing');
        }
        syncError = new SyncUncommittedError(undefined, error);
        return;
      }

      // Set default error if none set
      if (!(error instanceof BaseError)) {
        syncError = new SyncFailedError(undefined, error);
      }

      // Handle failed sync
      await this.logService?.logWarning(`Sync ${failedSync.uniqueId} failed`);
      if (failedSync.changeInfo) {
        await this.logService?.logInfo(failedSync.changeInfo);
      }

      const syncEnabled = await this.utilityService.isSyncEnabled();
      await this.showInterfaceAsSyncing();

      if (!syncEnabled) {
        return;
      }

      // Handle sync removed from service
      if (error instanceof SyncNotFoundError) {
        await this.setSyncRemoved();
        return;
      }

      // If local changes made, clear sync queue and refresh sync data if necessary
      if (failedSync.type !== SyncType.Local) {
        this.syncQueue = [];
        if (this.checkIfRefreshSyncedDataOnError(syncError)) {
          this.currentSync = null;
          await this.platformService?.queueLocalResync();
        }
      }

      // Check if sync should be disabled
      if (this.checkIfDisableSyncOnError(syncError)) {
        await this.disableSync();
      }

    } catch (handlingError) {
      await this.logService?.logError(handlingError as Error, 'Error while handling failed sync');
      throw handlingError;
    }

    throw syncError;
  }

  private async cancelSync(): Promise<void> {
    return this.disableSync();
  }

  private checkIfDisableSyncOnError(error: Error): boolean {
    return (
      error instanceof IncompleteSyncInfoError ||
      error instanceof SyncNotFoundError ||
      error instanceof SyncVersionNotSupportedError ||
      error instanceof TooManyRequestsError
    );
  }

  private checkIfRefreshSyncedDataOnError(error: Error): boolean {
    return (
      error instanceof BookmarkMappingNotFoundError ||
      error instanceof ContainerChangedError ||
      error instanceof DataOutOfSyncError ||
      error instanceof FailedCreateNativeBookmarksError ||
      error instanceof FailedGetNativeBookmarksError ||
      error instanceof FailedRemoveNativeBookmarksError ||
      error instanceof NativeBookmarkNotFoundError ||
      error instanceof BookmarkNotFoundError
    );
  }

  private async setSyncRemoved(): Promise<void> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      // Get current bookmarks and sync info
      const storeContent = await this.storeService.get([StoreKey.LastUpdated, StoreKey.SyncInfo]);
      const lastUpdated = storeContent[StoreKey.LastUpdated];
      const syncInfo = storeContent[StoreKey.SyncInfo];

      if (syncInfo) {
        const { id, password, version, ...trimmedSyncInfo } = syncInfo;
        
        const removedSync: RemovedSync = {
          bookmarks: [], // Would normally get cached bookmarks
          lastUpdated,
          syncInfo: trimmedSyncInfo
        };

        await this.storeService.set(StoreKey.RemovedSync, removedSync);
        
        await this.logService?.logWarning(
          `Sync ID ${syncInfo.id} was not found on remote service (last updated ${lastUpdated})`
        );
        
        await this.disableSync();
        await this.storeService.set(StoreKey.SyncInfo, trimmedSyncInfo);
      }
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to set sync removed');
      throw error;
    }
  }

  private async showInterfaceAsSyncing(syncType?: SyncType): Promise<void> {
    if (!this.platformService || !this.utilityService) {
      return;
    }

    try {
      // Update browser action icon with current sync type
      if (syncType !== undefined) {
        await this.platformService.refreshNativeInterface(undefined, syncType);
        return;
      }

      // Get cached sync enabled value and update browser action icon
      const syncEnabled = await this.utilityService.isSyncEnabled();
      await this.platformService.refreshNativeInterface(syncEnabled);
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to update interface sync status');
    }
  }

  // Utility methods for checking sync exists and version support
  async checkSyncExists(): Promise<boolean> {
    if (!this.utilityService) {
      throw new Error('Utility service not available');
    }

    try {
      const syncEnabled = await this.utilityService.isSyncEnabled();
      if (!syncEnabled) {
        throw new SyncDisabledError();
      }

      // In full implementation, this would check with API service
      // For now, we'll return true
      return true;
    } catch (error) {
      if (error instanceof SyncNotFoundError) {
        await this.setSyncRemoved();
        return false;
      }
      return true;
    }
  }

  async checkSyncVersionIsSupported(): Promise<void> {
    if (!this.utilityService || !this.platformService) {
      throw new Error('Required services not available');
    }

    try {
      const syncInfo = await this.utilityService.checkSyncCredentialsExist();
      const appVersion = await this.platformService.getAppVersion();
      
      // In full implementation, this would check with API service
      // const apiService = await this.getApiService();
      // const response = await apiService.getSyncVersion(syncInfo.id);
      // const bookmarksVersion = response.version;
      
      // For now, we'll assume version is supported
      // if (this.utilityService.compareVersions(bookmarksVersion ?? '0', appVersion, '>')) {
      //   throw new SyncVersionNotSupportedError();
      // }
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to check sync version support');
      throw error;
    }
  }

  // Get sync size (for UI display)
  async getSyncSize(): Promise<number> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      const encryptedBookmarks = await this.storeService.get<string>(StoreKey.Bookmarks);
      if (!encryptedBookmarks) {
        return 0;
      }

      // Return size in bytes of cached encrypted bookmarks
      const sizeInBytes = new TextEncoder().encode(encryptedBookmarks).byteLength;
      return sizeInBytes;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to get sync size');
      return 0;
    }
  }

  // Check if should display default page on error
  shouldDisplayDefaultPageOnError(error: Error): boolean {
    return this.checkIfDisableSyncOnError(error) || error instanceof SyncUncommittedError;
  }
}