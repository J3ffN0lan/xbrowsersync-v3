/**
 * Unit tests for SettingsService V3
 */

import { SettingsServiceV3 } from '../../modules/shared/services-v3/settings.service';
import { StoreServiceV3 } from '../../modules/shared/services-v3/store.service';
import { LogServiceV3 } from '../../modules/shared/services-v3/log.service';
import { StoreKey } from '../../modules/shared/store/store.enum';
import { AllSettings } from '../../modules/shared/settings/settings.interface';
import { createMockStorage } from '../setup/test-setup';

// Mock browser.storage
const mockStorage = createMockStorage();
(global as any).browser = {
  storage: {
    local: mockStorage
  }
};

describe('SettingsServiceV3', () => {
  let settingsService: SettingsServiceV3;
  let mockStoreService: jest.Mocked<StoreServiceV3>;
  let mockLogService: jest.Mocked<LogServiceV3>;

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

    // Create settings service with mocked dependencies
    settingsService = new SettingsServiceV3(mockStoreService, mockLogService);

    // Reset all mocks
    jest.clearAllMocks();
    mockStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Constructor and Setup', () => {
    it('should create SettingsService instance', () => {
      expect(settingsService).toBeInstanceOf(SettingsServiceV3);
    });

    it('should create SettingsService without dependencies', () => {
      const serviceWithoutDeps = new SettingsServiceV3();
      expect(serviceWithoutDeps).toBeInstanceOf(SettingsServiceV3);
    });

    it('should set store service after construction', () => {
      const service = new SettingsServiceV3();
      service.setStoreService(mockStoreService);
      // Service should now have store service set
    });

    it('should set log service after construction', () => {
      const service = new SettingsServiceV3();
      service.setLogService(mockLogService);
      // Service should now have log service set
    });
  });

  describe('all()', () => {
    it('should return all settings with correct defaults', async () => {
      const mockSettingsData = {
        [StoreKey.AlternateSearchBarPosition]: false,
        [StoreKey.AutoFetchMetadata]: true,
        [StoreKey.CheckForAppUpdates]: true,
        [StoreKey.DarkModeEnabled]: false,
        [StoreKey.DefaultToFolderView]: false,
        [StoreKey.SyncBookmarksToolbar]: false,
        [StoreKey.TelemetryEnabled]: true
      };
      mockStoreService.get.mockResolvedValueOnce(mockSettingsData);

      const result = await settingsService.all();

      expect(result).toEqual({
        alternateSearchBarPosition: false,
        autoFetchMetadata: true,
        checkForAppUpdates: true,
        darkModeEnabled: false,
        defaultToFolderView: false,
        syncBookmarksToolbar: false,
        telemetryEnabled: true
      });
      expect(mockStoreService.get).toHaveBeenCalledWith([
        StoreKey.AlternateSearchBarPosition,
        StoreKey.AutoFetchMetadata,
        StoreKey.CheckForAppUpdates,
        StoreKey.DarkModeEnabled,
        StoreKey.DefaultToFolderView,
        StoreKey.SyncBookmarksToolbar,
        StoreKey.TelemetryEnabled
      ]);
    });

    it('should handle missing store service', async () => {
      const serviceWithoutStore = new SettingsServiceV3();
      await expect(serviceWithoutStore.all()).rejects.toThrow('Store service not available');
    });

    it('should handle get settings errors', async () => {
      const error = new Error('Storage error');
      mockStoreService.get.mockRejectedValueOnce(error);

      await expect(settingsService.all()).rejects.toThrow('Storage error');
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to get all settings');
    });
  });

  describe('alternateSearchBarPosition()', () => {
    it('should get current value when no new value provided', async () => {
      mockStoreService.get.mockResolvedValueOnce(true);

      const result = await settingsService.alternateSearchBarPosition();

      expect(result).toBe(true);
      expect(mockStoreService.get).toHaveBeenCalledWith(StoreKey.AlternateSearchBarPosition);
    });

    it('should return false as default when value not set', async () => {
      mockStoreService.get.mockResolvedValueOnce(undefined);

      const result = await settingsService.alternateSearchBarPosition();

      expect(result).toBe(false);
    });

    it('should set new value when provided', async () => {
      mockStoreService.set.mockResolvedValueOnce(undefined);

      const result = await settingsService.alternateSearchBarPosition(true);

      expect(result).toBe(true);
      expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.AlternateSearchBarPosition, true);
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Search bar position setting: enabled');
    });

    it('should handle set operation errors', async () => {
      const error = new Error('Set error');
      mockStoreService.set.mockRejectedValueOnce(error);

      await expect(settingsService.alternateSearchBarPosition(true)).rejects.toThrow('Set error');
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to handle alternateSearchBarPosition setting');
    });

    it('should handle missing store service', async () => {
      const serviceWithoutStore = new SettingsServiceV3();
      await expect(serviceWithoutStore.alternateSearchBarPosition()).rejects.toThrow('Store service not available');
    });
  });

  describe('autoFetchMetadata()', () => {
    it('should return true as default when value not set', async () => {
      mockStoreService.get.mockResolvedValueOnce(undefined);

      const result = await settingsService.autoFetchMetadata();

      expect(result).toBe(true);
    });

    it('should return false when explicitly set to false', async () => {
      mockStoreService.get.mockResolvedValueOnce(false);

      const result = await settingsService.autoFetchMetadata();

      expect(result).toBe(false);
    });

    it('should set new value when provided', async () => {
      mockStoreService.set.mockResolvedValueOnce(undefined);

      const result = await settingsService.autoFetchMetadata(false);

      expect(result).toBe(false);
      expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.AutoFetchMetadata, false);
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Auto-fetch metadata setting: disabled');
    });
  });

  describe('checkForAppUpdates()', () => {
    it('should return true as default when value not set', async () => {
      mockStoreService.get.mockResolvedValueOnce(undefined);

      const result = await settingsService.checkForAppUpdates();

      expect(result).toBe(true);
    });

    it('should set new value when provided', async () => {
      mockStoreService.set.mockResolvedValueOnce(undefined);

      const result = await settingsService.checkForAppUpdates(false);

      expect(result).toBe(false);
      expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.CheckForAppUpdates, false);
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Check for app updates setting: disabled');
    });
  });

  describe('darkModeEnabled()', () => {
    it('should get current value and cache it', async () => {
      mockStoreService.get.mockResolvedValueOnce(true);

      const result1 = await settingsService.darkModeEnabled();
      const result2 = await settingsService.darkModeEnabled();

      expect(result1).toBe(true);
      expect(result2).toBe(true);
      expect(mockStoreService.get).toHaveBeenCalledTimes(1); // Should use cache on second call
    });

    it('should set new value and update cache', async () => {
      mockStoreService.set.mockResolvedValueOnce(undefined);

      const result = await settingsService.darkModeEnabled(true);

      expect(result).toBe(true);
      expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.DarkModeEnabled, true);
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Dark mode setting: enabled');

      // Test cache is updated
      const cachedResult = await settingsService.darkModeEnabled();
      expect(cachedResult).toBe(true);
      expect(mockStoreService.get).not.toHaveBeenCalled(); // Should use cache
    });

    it('should return cached dark mode value', () => {
      settingsService['_darkMode'] = true; // Set cache directly
      const result = settingsService.getCachedDarkMode();
      expect(result).toBe(true);
    });

    it('should clear cache', () => {
      settingsService['_darkMode'] = true; // Set cache directly
      settingsService.clearCache();
      expect(settingsService.getCachedDarkMode()).toBeNull();
    });
  });

  describe('defaultToFolderView()', () => {
    it('should return false as default', async () => {
      mockStoreService.get.mockResolvedValueOnce(undefined);

      const result = await settingsService.defaultToFolderView();

      expect(result).toBe(false);
    });

    it('should set new value when provided', async () => {
      mockStoreService.set.mockResolvedValueOnce(undefined);

      const result = await settingsService.defaultToFolderView(true);

      expect(result).toBe(true);
      expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.DefaultToFolderView, true);
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Folder view setting: enabled');
    });
  });

  describe('syncBookmarksToolbar()', () => {
    it('should return false as default', async () => {
      mockStoreService.get.mockResolvedValueOnce(undefined);

      const result = await settingsService.syncBookmarksToolbar();

      expect(result).toBe(false);
    });

    it('should set new value when provided', async () => {
      mockStoreService.set.mockResolvedValueOnce(undefined);

      const result = await settingsService.syncBookmarksToolbar(true);

      expect(result).toBe(true);
      expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.SyncBookmarksToolbar, true);
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Toolbar sync setting: enabled');
    });
  });

  describe('telemetryEnabled()', () => {
    it('should return true as default when value not set', async () => {
      mockStoreService.get.mockResolvedValueOnce(undefined);

      const result = await settingsService.telemetryEnabled();

      expect(result).toBe(true);
    });

    it('should set new value when provided', async () => {
      mockStoreService.set.mockResolvedValueOnce(undefined);

      const result = await settingsService.telemetryEnabled(false);

      expect(result).toBe(false);
      expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.TelemetryEnabled, false);
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Telemetry setting: disabled');
    });
  });

  describe('Utility Methods', () => {
    describe('resetToDefaults()', () => {
      it('should reset all settings to defaults', async () => {
        mockStoreService.set.mockResolvedValue(undefined);

        await settingsService.resetToDefaults();

        expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.AlternateSearchBarPosition, false);
        expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.AutoFetchMetadata, true);
        expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.CheckForAppUpdates, true);
        expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.DarkModeEnabled, false);
        expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.DefaultToFolderView, false);
        expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.SyncBookmarksToolbar, false);
        expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.TelemetryEnabled, true);
        expect(mockLogService.logInfo).toHaveBeenCalledWith('All settings reset to defaults');
      });

      it('should clear cache after reset', async () => {
        settingsService['_darkMode'] = true; // Set cache
        mockStoreService.set.mockResolvedValue(undefined);

        await settingsService.resetToDefaults();

        expect(settingsService.getCachedDarkMode()).toBeNull();
      });

      it('should handle reset errors', async () => {
        const error = new Error('Reset error');
        mockStoreService.set.mockRejectedValueOnce(error);

        await expect(settingsService.resetToDefaults()).rejects.toThrow('Reset error');
        expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to reset settings to defaults');
      });
    });

    describe('exportSettings()', () => {
      it('should export all settings', async () => {
        const mockSettings: AllSettings = {
          alternateSearchBarPosition: false,
          autoFetchMetadata: true,
          checkForAppUpdates: true,
          darkModeEnabled: false,
          defaultToFolderView: false,
          syncBookmarksToolbar: false,
          telemetryEnabled: true
        };

        const mockSettingsData = {
          [StoreKey.AlternateSearchBarPosition]: false,
          [StoreKey.AutoFetchMetadata]: true,
          [StoreKey.CheckForAppUpdates]: true,
          [StoreKey.DarkModeEnabled]: false,
          [StoreKey.DefaultToFolderView]: false,
          [StoreKey.SyncBookmarksToolbar]: false,
          [StoreKey.TelemetryEnabled]: true
        };
        mockStoreService.get.mockResolvedValueOnce(mockSettingsData);

        const result = await settingsService.exportSettings();

        expect(result).toEqual(mockSettings);
        expect(mockLogService.logInfo).toHaveBeenCalledWith('Settings exported successfully');
      });

      it('should handle export errors', async () => {
        const error = new Error('Export error');
        mockStoreService.get.mockRejectedValueOnce(error);

        await expect(settingsService.exportSettings()).rejects.toThrow('Export error');
        expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to export settings');
      });
    });

    describe('importSettings()', () => {
      it('should import partial settings', async () => {
        const settingsToImport = {
          darkModeEnabled: true,
          telemetryEnabled: false
        };
        mockStoreService.set.mockResolvedValue(undefined);

        await settingsService.importSettings(settingsToImport);

        expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.DarkModeEnabled, true);
        expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.TelemetryEnabled, false);
        expect(mockLogService.logInfo).toHaveBeenCalledWith('Settings imported successfully');
      });

      it('should import all settings', async () => {
        const allSettings: AllSettings = {
          alternateSearchBarPosition: true,
          autoFetchMetadata: false,
          checkForAppUpdates: false,
          darkModeEnabled: true,
          defaultToFolderView: true,
          syncBookmarksToolbar: true,
          telemetryEnabled: false
        };
        mockStoreService.set.mockResolvedValue(undefined);

        await settingsService.importSettings(allSettings);

        expect(mockStoreService.set).toHaveBeenCalledTimes(7);
        expect(mockLogService.logInfo).toHaveBeenCalledWith('Settings imported successfully');
      });

      it('should handle import errors', async () => {
        const error = new Error('Import error');
        mockStoreService.set.mockRejectedValueOnce(error);

        await expect(settingsService.importSettings({ darkModeEnabled: true })).rejects.toThrow('Import error');
        expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to import settings');
      });
    });

    describe('batchUpdate()', () => {
      it('should batch update settings and return all settings', async () => {
        const updates = {
          darkModeEnabled: true,
          telemetryEnabled: false
        };
        const allSettings: AllSettings = {
          alternateSearchBarPosition: false,
          autoFetchMetadata: true,
          checkForAppUpdates: true,
          darkModeEnabled: true,
          defaultToFolderView: false,
          syncBookmarksToolbar: false,
          telemetryEnabled: false
        };

        mockStoreService.set.mockResolvedValue(undefined);
        const mockSettingsData = {
          [StoreKey.AlternateSearchBarPosition]: false,
          [StoreKey.AutoFetchMetadata]: true,
          [StoreKey.CheckForAppUpdates]: true,
          [StoreKey.DarkModeEnabled]: true,
          [StoreKey.DefaultToFolderView]: false,
          [StoreKey.SyncBookmarksToolbar]: false,
          [StoreKey.TelemetryEnabled]: false
        };
        mockStoreService.get.mockResolvedValueOnce(mockSettingsData);

        const result = await settingsService.batchUpdate(updates);

        expect(result).toEqual(allSettings);
      });
    });
  });

  describe('Error Handling', () => {
    it('should handle missing store service for all methods', async () => {
      const serviceWithoutStore = new SettingsServiceV3();

      await expect(serviceWithoutStore.alternateSearchBarPosition()).rejects.toThrow('Store service not available');
      await expect(serviceWithoutStore.autoFetchMetadata()).rejects.toThrow('Store service not available');
      await expect(serviceWithoutStore.checkForAppUpdates()).rejects.toThrow('Store service not available');
      await expect(serviceWithoutStore.darkModeEnabled()).rejects.toThrow('Store service not available');
      await expect(serviceWithoutStore.defaultToFolderView()).rejects.toThrow('Store service not available');
      await expect(serviceWithoutStore.syncBookmarksToolbar()).rejects.toThrow('Store service not available');
      await expect(serviceWithoutStore.telemetryEnabled()).rejects.toThrow('Store service not available');
      await expect(serviceWithoutStore.resetToDefaults()).rejects.toThrow('Store service not available');
      await expect(serviceWithoutStore.exportSettings()).rejects.toThrow('Store service not available');
      await expect(serviceWithoutStore.importSettings({})).rejects.toThrow('Store service not available');
    });

    it('should handle storage errors for get operations', async () => {
      const error = new Error('Storage error');
      mockStoreService.get.mockRejectedValue(error);

      await expect(settingsService.alternateSearchBarPosition()).rejects.toThrow('Storage error');
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to handle alternateSearchBarPosition setting');
    });

    it('should handle storage errors for set operations', async () => {
      const error = new Error('Storage error');
      mockStoreService.set.mockRejectedValue(error);

      await expect(settingsService.alternateSearchBarPosition(true)).rejects.toThrow('Storage error');
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to handle alternateSearchBarPosition setting');
    });
  });
});