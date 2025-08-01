/**
 * Unit tests for StoreService V3
 */

import { StoreServiceV3 } from '../../modules/shared/services-v3/store.service';
import { LogServiceV3 } from '../../modules/shared/services-v3/log.service';
import { StoreKey } from '../../modules/shared/store/store.enum';
import { TraceLogItem } from '../../modules/shared/store/store.interface';
import { LogLevel } from '../../modules/shared/log/log.enum';
import { createMockStorage } from '../setup/test-setup';

// Mock browser.storage
const mockStorage = createMockStorage();
(global as any).browser = {
  storage: {
    local: mockStorage
  }
};

describe('StoreServiceV3', () => {
  let storeService: StoreServiceV3;
  let mockLogService: jest.Mocked<LogServiceV3>;

  beforeEach(() => {
    // Create mock log service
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

    // Create store service with mock log service
    storeService = new StoreServiceV3(mockLogService);

    // Reset storage mock
    mockStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Constructor and Setup', () => {
    it('should create StoreService instance', () => {
      expect(storeService).toBeInstanceOf(StoreServiceV3);
    });

    it('should create StoreService without log service', () => {
      const serviceWithoutLog = new StoreServiceV3();
      expect(serviceWithoutLog).toBeInstanceOf(StoreServiceV3);
    });

    it('should set log service after construction', () => {
      const service = new StoreServiceV3();
      service.setLogService(mockLogService);
      // Service should now have log service set
    });
  });

  describe('init', () => {
    it('should initialize with default values', async () => {
      await storeService.init();

      expect(storeService.isInitialized()).toBe(true);
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Store service initialized with default values');
    });

    it('should set all default store values', async () => {
      await storeService.init();

      const storage = mockStorage._getStorage();
      expect(storage.get(StoreKey.AlternateSearchBarPosition)).toBe(false);
      expect(storage.get(StoreKey.AutoFetchMetadata)).toBe(true);
      expect(storage.get(StoreKey.CheckForAppUpdates)).toBe(true);
      expect(storage.get(StoreKey.DarkModeEnabled)).toBe(false);
      expect(storage.get(StoreKey.DefaultToFolderView)).toBe(false);
      expect(storage.get(StoreKey.DisplayHelp)).toBe(true);
      expect(storage.get(StoreKey.SyncEnabled)).toBe(false);
      expect(storage.get(StoreKey.TelemetryEnabled)).toBe(true);
    });

    it('should not initialize twice', async () => {
      await storeService.init();
      await storeService.init();

      expect(mockLogService.logInfo).toHaveBeenCalledTimes(1);
    });

    it('should handle initialization errors', async () => {
      mockStorage.clear.mockRejectedValueOnce(new Error('Clear failed'));

      await expect(storeService.init()).rejects.toThrow('Clear failed');
      expect(mockLogService.logError).toHaveBeenCalled();
    });
  });

  describe('get', () => {
    beforeEach(async () => {
      await storeService.init();
    });

    it('should get single value by key', async () => {
      const value = await storeService.get(StoreKey.DarkModeEnabled);
      expect(value).toBe(false);
    });

    it('should get multiple values by array of keys', async () => {
      const keys = [StoreKey.DarkModeEnabled, StoreKey.AutoFetchMetadata];
      const values = await storeService.get(keys);

      expect(values).toEqual({
        [StoreKey.DarkModeEnabled]: false,
        [StoreKey.AutoFetchMetadata]: true
      });
    });

    it('should get all values when no keys provided', async () => {
      const allValues = await storeService.get();
      
      expect(allValues).toHaveProperty(StoreKey.DarkModeEnabled);
      expect(allValues).toHaveProperty(StoreKey.AutoFetchMetadata);
    });

    it('should handle trace log separately', async () => {
      const testLogEntry: TraceLogItem = {
        level: LogLevel.Info,
        message: 'Test log',
        timestamp: Date.now()
      };

      // Add trace log entry
      await storeService.set(StoreKey.TraceLog, testLogEntry);

      const traceLog = await storeService.get(StoreKey.TraceLog);
      expect(Array.isArray(traceLog)).toBe(true);
      expect(traceLog).toContainEqual(testLogEntry);
    });

    it('should return empty array for non-existent trace log', async () => {
      const traceLog = await storeService.get(StoreKey.TraceLog);
      expect(traceLog).toEqual([]);
    });

    it('should handle get errors', async () => {
      mockStorage.get.mockRejectedValueOnce(new Error('Get failed'));

      await expect(storeService.get(StoreKey.DarkModeEnabled)).rejects.toThrow('Get failed');
      expect(mockLogService.logError).toHaveBeenCalled();
    });
  });

  describe('set', () => {
    beforeEach(async () => {
      await storeService.init();
    });

    it('should set single value', async () => {
      await storeService.set(StoreKey.DarkModeEnabled, true);

      const value = await storeService.get(StoreKey.DarkModeEnabled);
      expect(value).toBe(true);
    });

    it('should remove value when set to undefined', async () => {
      await storeService.set(StoreKey.DarkModeEnabled, true);
      await storeService.set(StoreKey.DarkModeEnabled, undefined);

      const value = await storeService.get(StoreKey.DarkModeEnabled);
      expect(value).toBeUndefined();
    });

    it('should handle empty key', async () => {
      await expect(storeService.set('', 'value')).resolves.toBeUndefined();
    });

    it('should handle trace log entries specially', async () => {
      const logEntry1: TraceLogItem = {
        level: LogLevel.Info,
        message: 'First entry',
        timestamp: 1000
      };
      const logEntry2: TraceLogItem = {
        level: LogLevel.Warn,
        message: 'Second entry',
        timestamp: 2000
      };

      await storeService.set(StoreKey.TraceLog, logEntry1);
      await storeService.set(StoreKey.TraceLog, logEntry2);

      const traceLog = await storeService.get(StoreKey.TraceLog);
      expect(traceLog).toHaveLength(2);
      expect(traceLog).toContainEqual(logEntry1);
      expect(traceLog).toContainEqual(logEntry2);
    });

    it('should limit trace log entries', async () => {
      // Create many log entries
      const entries = Array.from({ length: 1050 }, (_, i) => ({
        level: LogLevel.Info,
        message: `Entry ${i}`,
        timestamp: i
      }));

      for (const entry of entries) {
        await storeService.set(StoreKey.TraceLog, entry);
      }

      const traceLog = await storeService.get(StoreKey.TraceLog);
      expect(traceLog.length).toBeLessThanOrEqual(1000);
    });

    it('should handle set errors', async () => {
      mockStorage.set.mockRejectedValueOnce(new Error('Set failed'));

      await expect(storeService.set(StoreKey.DarkModeEnabled, true)).rejects.toThrow('Set failed');
      expect(mockLogService.logError).toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    beforeEach(async () => {
      await storeService.init();
      await storeService.set(StoreKey.DarkModeEnabled, true);
      await storeService.set(StoreKey.AutoFetchMetadata, false);
    });

    it('should remove single key', async () => {
      await storeService.remove(StoreKey.DarkModeEnabled);

      const value = await storeService.get(StoreKey.DarkModeEnabled);
      expect(value).toBeUndefined();
    });

    it('should remove multiple keys', async () => {
      await storeService.remove([StoreKey.DarkModeEnabled, StoreKey.AutoFetchMetadata]);

      const values = await storeService.get([StoreKey.DarkModeEnabled, StoreKey.AutoFetchMetadata]);
      expect(values[StoreKey.DarkModeEnabled]).toBeUndefined();
      expect(values[StoreKey.AutoFetchMetadata]).toBeUndefined();
    });

    it('should handle remove errors', async () => {
      mockStorage.remove.mockRejectedValueOnce(new Error('Remove failed'));

      await expect(storeService.remove(StoreKey.DarkModeEnabled)).rejects.toThrow('Remove failed');
      expect(mockLogService.logError).toHaveBeenCalled();
    });
  });

  describe('keys', () => {
    beforeEach(async () => {
      await storeService.init();
    });

    it('should return all storage keys', async () => {
      const keys = await storeService.keys();

      expect(keys).toContain(StoreKey.DarkModeEnabled);
      expect(keys).toContain(StoreKey.AutoFetchMetadata);
      expect(Array.isArray(keys)).toBe(true);
    });

    it('should handle keys errors', async () => {
      mockStorage.get.mockRejectedValueOnce(new Error('Keys failed'));

      const keys = await storeService.keys();
      expect(keys).toEqual([]);
      expect(mockLogService.logError).toHaveBeenCalled();
    });
  });

  describe('clear', () => {
    beforeEach(async () => {
      await storeService.init();
    });

    it('should clear all storage', async () => {
      await storeService.clear();

      const keys = await storeService.keys();
      expect(keys).toHaveLength(0);
    });

    it('should handle clear errors', async () => {
      mockStorage.clear.mockRejectedValueOnce(new Error('Clear failed'));

      await expect(storeService.clear()).rejects.toThrow('Clear failed');
      expect(mockLogService.logError).toHaveBeenCalled();
    });
  });

  describe('Utility Methods', () => {
    beforeEach(async () => {
      await storeService.init();
    });

    describe('getStorageUsage', () => {
      it('should return storage usage information', async () => {
        mockStorage.getBytesInUse.mockResolvedValue(2048);

        const usage = await storeService.getStorageUsage();

        expect(usage).toEqual({
          bytesInUse: 2048,
          quotaBytes: 10485760
        });
      });

      it('should handle storage usage errors', async () => {
        mockStorage.getBytesInUse.mockRejectedValueOnce(new Error('Usage failed'));

        const usage = await storeService.getStorageUsage();
        expect(usage).toEqual({ bytesInUse: 0, quotaBytes: 0 });
      });

      it('should handle missing getBytesInUse method', async () => {
        delete (mockStorage as any).getBytesInUse;

        const usage = await storeService.getStorageUsage();
        expect(usage).toEqual({ bytesInUse: 0, quotaBytes: 0 });
      });
    });

    describe('exportAllData', () => {
      it('should export all storage data', async () => {
        await storeService.set('testKey', 'testValue');

        const exported = await storeService.exportAllData();

        expect(exported).toHaveProperty('testKey', 'testValue');
      });

      it('should handle export errors', async () => {
        mockStorage.get.mockRejectedValueOnce(new Error('Export failed'));

        const exported = await storeService.exportAllData();
        expect(exported).toEqual({});
        expect(mockLogService.logError).toHaveBeenCalled();
      });
    });

    describe('importData', () => {
      it('should import data to storage', async () => {
        const dataToImport = {
          testKey1: 'value1',
          testKey2: 'value2'
        };

        await storeService.importData(dataToImport);

        const value1 = await storeService.get('testKey1');
        const value2 = await storeService.get('testKey2');
        expect(value1).toBe('value1');
        expect(value2).toBe('value2');
        expect(mockLogService.logInfo).toHaveBeenCalledWith('Imported 2 store items');
      });

      it('should handle import errors', async () => {
        mockStorage.set.mockRejectedValueOnce(new Error('Import failed'));

        await expect(storeService.importData({ test: 'value' })).rejects.toThrow('Import failed');
        expect(mockLogService.logError).toHaveBeenCalled();
      });
    });

    describe('validateStore', () => {
      it('should validate store integrity', async () => {
        const isValid = await storeService.validateStore();

        expect(isValid).toBe(true);
        expect(mockLogService.logInfo).toHaveBeenCalledWith('Store validation passed');
      });

      it('should detect store validation failures', async () => {
        // Mock a scenario where get returns wrong value
        mockStorage.get.mockImplementationOnce((key) => {
          if (key === '__store_validation_test__') {
            return Promise.resolve({ '__store_validation_test__': 'wrong_value' });
          }
          return Promise.resolve({});
        });

        const isValid = await storeService.validateStore();

        expect(isValid).toBe(false);
        expect(mockLogService.logWarning).toHaveBeenCalledWith('Store validation failed');
      });

      it('should handle validation errors', async () => {
        mockStorage.set.mockRejectedValueOnce(new Error('Validation error'));

        const isValid = await storeService.validateStore();

        expect(isValid).toBe(false);
        expect(mockLogService.logError).toHaveBeenCalled();
      });
    });
  });

  describe('Trace Log Special Handling', () => {
    beforeEach(async () => {
      await storeService.init();
    });

    it('should handle corrupted trace log gracefully', async () => {
      // Manually corrupt the trace log in storage
      mockStorage._getStorage().set(StoreKey.TraceLog, 'corrupted_data');

      const logEntry: TraceLogItem = {
        level: LogLevel.Info,
        message: 'New entry',
        timestamp: Date.now()
      };

      // Should not throw and should create new array
      await storeService.set(StoreKey.TraceLog, logEntry);

      const traceLog = await storeService.get(StoreKey.TraceLog);
      expect(Array.isArray(traceLog)).toBe(true);
      expect(traceLog).toContainEqual(logEntry);
    });

    it('should maintain trace log order', async () => {
      const entries = [
        { level: LogLevel.Info, message: 'First', timestamp: 1000 },
        { level: LogLevel.Warn, message: 'Second', timestamp: 2000 },
        { level: LogLevel.Error, message: 'Third', timestamp: 3000 }
      ];

      for (const entry of entries) {
        await storeService.set(StoreKey.TraceLog, entry);
      }

      const traceLog = await storeService.get(StoreKey.TraceLog);
      expect(traceLog[0]).toEqual(entries[0]);
      expect(traceLog[1]).toEqual(entries[1]);
      expect(traceLog[2]).toEqual(entries[2]);
    });
  });

  describe('Error Recovery', () => {
    it('should recover from storage access errors', async () => {
      // First call fails, second succeeds
      mockStorage.get
        .mockRejectedValueOnce(new Error('Temporary error'))
        .mockResolvedValueOnce({ testKey: 'testValue' });

      // First call should fail
      await expect(storeService.get('testKey')).rejects.toThrow('Temporary error');

      // Second call should succeed
      const value = await storeService.get('testKey');
      expect(value).toBe('testValue');
    });

    it('should handle initialization failure recovery', async () => {
      mockStorage.clear.mockRejectedValueOnce(new Error('Init failed'));

      // First init should fail
      await expect(storeService.init()).rejects.toThrow('Init failed');
      expect(storeService.isInitialized()).toBe(false);

      // Reset mock to succeed
      mockStorage.clear.mockResolvedValueOnce(undefined);

      // Second init should succeed
      await storeService.init();
      expect(storeService.isInitialized()).toBe(true);
    });
  });
});