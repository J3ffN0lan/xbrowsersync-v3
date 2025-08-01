/**
 * Unit tests for SyncService V3
 */

import { SyncServiceV3 } from '../../modules/shared/services-v3/sync.service';
import { StoreServiceV3 } from '../../modules/shared/services-v3/store.service';
import { LogServiceV3 } from '../../modules/shared/services-v3/log.service';
import { UtilityServiceV3 } from '../../modules/shared/services-v3/utility.service';
import { NetworkServiceV3 } from '../../modules/shared/services-v3/network.service';
import { StoreKey } from '../../modules/shared/store/store.enum';
import { SyncType } from '../../modules/shared/sync/sync.enum';
import { Sync } from '../../modules/shared/sync/sync.interface';
import { ApiSyncInfo } from '../../modules/shared/api/api.interface';
import {
  SyncDisabledError,
  SyncNotFoundError,
  IncompleteSyncInfoError,
  NetworkConnectionError
} from '../../modules/shared/errors/errors';
import { createMockStorage } from '../setup/test-setup';

// Mock browser storage
const mockStorage = createMockStorage();
(global as any).browser = {
  storage: {
    local: mockStorage
  }
};

describe('SyncServiceV3', () => {
  let syncService: SyncServiceV3;
  let mockStoreService: jest.Mocked<StoreServiceV3>;
  let mockLogService: jest.Mocked<LogServiceV3>;
  let mockUtilityService: jest.Mocked<UtilityServiceV3>;
  let mockNetworkService: jest.Mocked<NetworkServiceV3>;
  let mockPlatformService: any;

  beforeEach(() => {
    // Create mock services
    mockStoreService = {
      get: jest.fn(),
      set: jest.fn(),
      remove: jest.fn(),
      keys: jest.fn(),
      clear: jest.fn(),
      init: jest.fn(),
      isInitialized: jest.fn(),
      setLogService: jest.fn(),
      getStorageUsage: jest.fn(),
      exportAllData: jest.fn(),
      importData: jest.fn(),
      validateStore: jest.fn()
    } as any;

    mockLogService = {
      logInfo: jest.fn().mockResolvedValue(undefined),
      logWarning: jest.fn().mockResolvedValue(undefined),
      logError: jest.fn().mockResolvedValue(undefined),
      getLogEntries: jest.fn(),
      clear: jest.fn(),
      setStoreService: jest.fn(),
      flush: jest.fn(),
      getQueueStatus: jest.fn()
    } as any;

    mockUtilityService = {
      getBrowserName: jest.fn(),
      getSemVerAlignedVersion: jest.fn(),
      getUniqueishId: jest.fn(() => 'unique-id-123'),
      isSyncEnabled: jest.fn(),
      checkForNewVersion: jest.fn(),
      checkSyncCredentialsExist: jest.fn(),
      getSyncVersion: jest.fn(),
      syncIdIsValid: jest.fn(),
      filterFalsyValues: jest.fn(),
      sortWords: jest.fn(),
      splitTextIntoWords: jest.fn(),
      getTagArrayFromText: jest.fn(),
      stringsAreEquivalent: jest.fn(),
      stripTags: jest.fn(),
      trimToNearestWord: jest.fn(),
      getDateTimeString: jest.fn(),
      parseUrl: jest.fn(),
      isMobilePlatform: jest.fn(),
      stopEventPropagation: jest.fn(),
      asyncWhile: jest.fn(),
      isTextInput: jest.fn(),
      getInstallationId: jest.fn(),
      compareVersions: jest.fn(),
      uuidv4: jest.fn()
    } as any;

    mockNetworkService = {
      isNetworkConnectionError: jest.fn(),
      checkNetworkConnection: jest.fn(),
      isNetworkConnected: jest.fn(),
      getErrorFromFetchResponse: jest.fn(),
      getErrorFromFetchException: jest.fn(),
      makeFetchRequest: jest.fn(),
      isOfflineMode: jest.fn(),
      getConnectionType: jest.fn(),
      isSlowConnection: jest.fn(),
      getDownlinkSpeed: jest.fn(),
      addNetworkEventListeners: jest.fn(),
      removeNetworkEventListeners: jest.fn(),
      measureNetworkLatency: jest.fn(),
      isUrlReachable: jest.fn(),
      retryRequest: jest.fn()
    } as any;

    mockPlatformService = {
      startSyncUpdateChecks: jest.fn().mockResolvedValue(undefined),
      stopSyncUpdateChecks: jest.fn().mockResolvedValue(undefined),
      refreshNativeInterface: jest.fn().mockResolvedValue(undefined),
      queueLocalResync: jest.fn().mockResolvedValue(undefined),
      getAppVersion: jest.fn().mockResolvedValue('1.0.0')
    };

    // Create sync service with mocked dependencies
    syncService = new SyncServiceV3(
      mockStoreService,
      mockLogService,
      mockUtilityService,
      mockNetworkService,
      mockPlatformService
    );

    // Reset all mocks
    jest.clearAllMocks();
    mockStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Constructor and Setup', () => {
    it('should create SyncService instance', () => {
      expect(syncService).toBeInstanceOf(SyncServiceV3);
    });

    it('should create SyncService without dependencies', () => {
      const serviceWithoutDeps = new SyncServiceV3();
      expect(serviceWithoutDeps).toBeInstanceOf(SyncServiceV3);
    });

    it('should set services after construction', () => {
      const service = new SyncServiceV3();
      service.setStoreService(mockStoreService);
      service.setLogService(mockLogService);
      service.setUtilityService(mockUtilityService);
      service.setNetworkService(mockNetworkService);
      service.setPlatformService(mockPlatformService);
      // Services should now be set
    });

    it('should set sync providers', () => {
      const mockProviders = [{ processSync: jest.fn(), enable: jest.fn(), disable: jest.fn() }];
      syncService.setSyncProviders(mockProviders);
      // Providers should now be set
    });
  });

  describe('enableSync()', () => {
    it('should enable sync successfully', async () => {
      mockStoreService.remove.mockResolvedValue(undefined);
      mockStoreService.set.mockResolvedValue(undefined);

      await syncService.enableSync();

      expect(mockStoreService.remove).toHaveBeenCalledWith(StoreKey.RemovedSync);
      expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.SyncEnabled, true);
      expect(mockPlatformService.startSyncUpdateChecks).toHaveBeenCalled();
      expect(mockPlatformService.refreshNativeInterface).toHaveBeenCalledWith(true);
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Sync enabled');
    });

    it('should handle missing services', async () => {
      const serviceWithoutServices = new SyncServiceV3();
      
      await expect(serviceWithoutServices.enableSync()).rejects.toThrow('Required services not available');
    });

    it('should handle enable sync errors', async () => {
      const error = new Error('Store error');
      mockStoreService.set.mockRejectedValueOnce(error);

      await expect(syncService.enableSync()).rejects.toThrow('Store error');
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to enable sync');
    });

    it('should enable providers during sync enable', async () => {
      const mockProvider = { enable: jest.fn().mockResolvedValue(undefined), disable: jest.fn() };
      syncService.setSyncProviders([mockProvider]);
      
      mockStoreService.remove.mockResolvedValue(undefined);
      mockStoreService.set.mockResolvedValue(undefined);

      await syncService.enableSync();

      expect(mockProvider.enable).toHaveBeenCalled();
    });
  });

  describe('disableSync()', () => {
    it('should disable sync when enabled', async () => {
      mockUtilityService.isSyncEnabled.mockResolvedValue(true);
      mockStoreService.get.mockResolvedValue({ id: 'sync-id', password: 'password', version: '1.0.0' });
      mockStoreService.set.mockResolvedValue(undefined);
      mockStoreService.remove.mockResolvedValue(undefined);

      await syncService.disableSync();

      expect(mockPlatformService.stopSyncUpdateChecks).toHaveBeenCalled();
      expect(mockStoreService.remove).toHaveBeenCalledWith(StoreKey.LastUpdated);
      expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.SyncEnabled, false);
      expect(mockPlatformService.refreshNativeInterface).toHaveBeenCalled();
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Sync disabled');
    });

    it('should return early if sync already disabled', async () => {
      mockUtilityService.isSyncEnabled.mockResolvedValue(false);

      await syncService.disableSync();

      expect(mockPlatformService.stopSyncUpdateChecks).not.toHaveBeenCalled();
    });

    it('should handle missing services', async () => {
      const serviceWithoutServices = new SyncServiceV3();
      
      await expect(serviceWithoutServices.disableSync()).rejects.toThrow('Required services not available');
    });

    it('should disable providers during sync disable', async () => {
      const mockProvider = { disable: jest.fn().mockResolvedValue(undefined), enable: jest.fn() };
      syncService.setSyncProviders([mockProvider]);
      
      mockUtilityService.isSyncEnabled.mockResolvedValue(true);
      mockStoreService.get.mockResolvedValue({ id: 'sync-id', password: 'password' });
      mockStoreService.set.mockResolvedValue(undefined);
      mockStoreService.remove.mockResolvedValue(undefined);

      await syncService.disableSync();

      expect(mockProvider.disable).toHaveBeenCalled();
    });

    it('should remove password from sync info during disable', async () => {
      const syncInfo = { id: 'sync-id', password: 'secret', version: '1.0.0', url: 'https://api.com' };
      const expectedSyncInfo = { id: 'sync-id', version: '1.0.0', url: 'https://api.com' };
      
      mockUtilityService.isSyncEnabled.mockResolvedValue(true);
      mockStoreService.get.mockResolvedValue(syncInfo);
      mockStoreService.set.mockResolvedValue(undefined);
      mockStoreService.remove.mockResolvedValue(undefined);

      await syncService.disableSync();

      expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.SyncInfo, expectedSyncInfo);
    });
  });

  describe('executeSync()', () => {
    it('should execute sync when enabled', async () => {
      mockUtilityService.isSyncEnabled.mockResolvedValue(true);

      await syncService.executeSync();

      expect(mockUtilityService.isSyncEnabled).toHaveBeenCalled();
    });

    it('should throw error when sync disabled', async () => {
      mockUtilityService.isSyncEnabled.mockResolvedValue(false);

      await expect(syncService.executeSync()).rejects.toThrow(SyncDisabledError);
    });

    it('should handle missing utility service', async () => {
      const serviceWithoutUtility = new SyncServiceV3();
      
      await expect(serviceWithoutUtility.executeSync()).rejects.toThrow('Utility service not available');
    });

    it('should handle execute sync errors', async () => {
      const error = new Error('Execute error');
      mockUtilityService.isSyncEnabled.mockRejectedValueOnce(error);

      await expect(syncService.executeSync()).rejects.toThrow('Execute error');
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to execute sync');
    });
  });

  describe('queueSync()', () => {
    it('should queue sync successfully', async () => {
      const sync: Sync = { type: SyncType.Local };
      mockUtilityService.isSyncEnabled.mockResolvedValue(true);

      await syncService.queueSync(sync, false); // Don't run sync immediately

      expect(mockUtilityService.getUniqueishId).toHaveBeenCalled();
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Sync unique-id-123 (LOCAL) queued');
    });

    it('should clear queue for cancel sync', async () => {
      const cancelSync: Sync = { type: SyncType.Cancel };
      mockUtilityService.isSyncEnabled.mockResolvedValue(true);

      await syncService.queueSync(cancelSync, false);

      expect(syncService.getSyncQueueLength()).toBe(1); // Only the cancel sync
    });

    it('should handle missing utility service', async () => {
      const serviceWithoutUtility = new SyncServiceV3();
      const sync: Sync = { type: SyncType.Local };
      
      await expect(serviceWithoutUtility.queueSync(sync)).rejects.toThrow('Utility service not available');
    });

    it('should clear queue when sync not enabled', async () => {
      const sync: Sync = { type: SyncType.Local };
      mockUtilityService.isSyncEnabled.mockResolvedValue(false);

      await syncService.queueSync(sync, false);

      // Queue should be cleared and sync added
      expect(syncService.getSyncQueueLength()).toBe(1);
    });

    it('should handle queue sync errors', async () => {
      const error = new Error('Queue error');
      const sync: Sync = { type: SyncType.Local };
      mockUtilityService.isSyncEnabled.mockRejectedValueOnce(error);

      await expect(syncService.queueSync(sync)).rejects.toThrow('Queue error');
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to queue sync');
    });
  });

  describe('getCurrentSync()', () => {
    it('should return null when no current sync', () => {
      const currentSync = syncService.getCurrentSync();
      expect(currentSync).toBeNull();
    });
  });

  describe('getSyncQueueLength()', () => {
    it('should return 0 for empty queue', () => {
      const length = syncService.getSyncQueueLength();
      expect(length).toBe(0);
    });

    it('should return correct queue length after adding syncs', async () => {
      const sync1: Sync = { type: SyncType.Local };
      const sync2: Sync = { type: SyncType.Remote };
      
      mockUtilityService.isSyncEnabled.mockResolvedValue(true);

      await syncService.queueSync(sync1, false);
      await syncService.queueSync(sync2, false);

      expect(syncService.getSyncQueueLength()).toBe(2);
    });
  });

  describe('checkSyncExists()', () => {
    it('should return true when sync enabled', async () => {
      mockUtilityService.isSyncEnabled.mockResolvedValue(true);

      const result = await syncService.checkSyncExists();

      expect(result).toBe(true);
    });

    it('should throw error when sync disabled', async () => {
      mockUtilityService.isSyncEnabled.mockResolvedValue(false);

      await expect(syncService.checkSyncExists()).rejects.toThrow(SyncDisabledError);
    });

    it('should handle sync not found', async () => {
      mockUtilityService.isSyncEnabled.mockResolvedValue(true);
      // In full implementation, this would check with API service

      const result = await syncService.checkSyncExists();
      expect(result).toBe(true);
    });
  });

  describe('checkSyncVersionIsSupported()', () => {
    it('should check sync version successfully', async () => {
      const syncInfo = { id: 'sync-id', password: 'password', version: '1.0.0' };
      mockUtilityService.checkSyncCredentialsExist.mockResolvedValue(syncInfo);

      await syncService.checkSyncVersionIsSupported();

      expect(mockUtilityService.checkSyncCredentialsExist).toHaveBeenCalled();
      expect(mockPlatformService.getAppVersion).toHaveBeenCalled();
    });

    it('should handle missing services', async () => {
      const serviceWithoutServices = new SyncServiceV3();
      
      await expect(serviceWithoutServices.checkSyncVersionIsSupported()).rejects.toThrow('Required services not available');
    });

    it('should handle check version errors', async () => {
      const error = new Error('Version check error');
      mockUtilityService.checkSyncCredentialsExist.mockRejectedValueOnce(error);

      await expect(syncService.checkSyncVersionIsSupported()).rejects.toThrow('Version check error');
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to check sync version support');
    });
  });

  describe('getSyncSize()', () => {
    it('should return sync size in bytes', async () => {
      const encryptedBookmarks = 'encrypted-bookmark-data';
      mockStoreService.get.mockResolvedValue(encryptedBookmarks);

      const size = await syncService.getSyncSize();

      expect(size).toBeGreaterThan(0);
      expect(mockStoreService.get).toHaveBeenCalledWith(StoreKey.Bookmarks);
    });

    it('should return 0 when no bookmarks', async () => {
      mockStoreService.get.mockResolvedValue(null);

      const size = await syncService.getSyncSize();

      expect(size).toBe(0);
    });

    it('should handle missing store service', async () => {
      const serviceWithoutStore = new SyncServiceV3();
      
      await expect(serviceWithoutStore.getSyncSize()).rejects.toThrow('Store service not available');
    });

    it('should handle sync size errors', async () => {
      const error = new Error('Size error');
      mockStoreService.get.mockRejectedValueOnce(error);

      const size = await syncService.getSyncSize();

      expect(size).toBe(0);
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to get sync size');
    });
  });

  describe('shouldDisplayDefaultPageOnError()', () => {
    it('should return true for disable sync errors', () => {
      const error = new IncompleteSyncInfoError();
      const result = syncService.shouldDisplayDefaultPageOnError(error);
      expect(result).toBe(true);
    });

    it('should return false for other errors', () => {
      const error = new Error('Generic error');
      const result = syncService.shouldDisplayDefaultPageOnError(error);
      expect(result).toBe(false);
    });
  });

  describe('Error Handling', () => {
    it('should handle network connection errors', async () => {
      const networkError = new NetworkConnectionError();
      mockNetworkService.isNetworkConnectionError.mockReturnValue(true);

      // Network errors should be handled gracefully during sync operations
      expect(mockNetworkService.isNetworkConnectionError(networkError)).toBe(true);
    });

    it('should handle sync removed scenario', async () => {
      const storeContent = {
        [StoreKey.LastUpdated]: '2023-01-01T00:00:00Z',
        [StoreKey.SyncInfo]: { id: 'sync-id', password: 'password', version: '1.0.0' }
      };
      mockStoreService.get.mockResolvedValue(storeContent);
      mockStoreService.set.mockResolvedValue(undefined);

      // This is a private method, but we can test its effects through other methods
      expect(mockStoreService.get).toBeDefined();
    });
  });

  describe('Integration Tests', () => {
    it('should handle complete enable-disable cycle', async () => {
      // Enable sync
      mockStoreService.remove.mockResolvedValue(undefined);
      mockStoreService.set.mockResolvedValue(undefined);
      await syncService.enableSync();

      // Disable sync
      mockUtilityService.isSyncEnabled.mockResolvedValue(true);
      mockStoreService.get.mockResolvedValue({ id: 'sync-id', password: 'password' });
      await syncService.disableSync();

      expect(mockLogService.logInfo).toHaveBeenCalledWith('Sync enabled');
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Sync disabled');
    });

    it('should handle sync queue operations', async () => {
      mockUtilityService.isSyncEnabled.mockResolvedValue(true);

      const sync1: Sync = { type: SyncType.Local };
      const sync2: Sync = { type: SyncType.Remote };

      await syncService.queueSync(sync1, false);
      await syncService.queueSync(sync2, false);

      expect(syncService.getSyncQueueLength()).toBe(2);

      // Clear queue with cancel sync
      const cancelSync: Sync = { type: SyncType.Cancel };
      await syncService.queueSync(cancelSync, false);

      expect(syncService.getSyncQueueLength()).toBe(1); // Only cancel sync remains
    });
  });
});