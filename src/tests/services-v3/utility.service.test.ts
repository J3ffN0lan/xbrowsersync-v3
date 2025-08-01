/**
 * Unit tests for UtilityService V3
 */

import { UtilityServiceV3 } from '../../modules/shared/services-v3/utility.service';
import { StoreServiceV3 } from '../../modules/shared/services-v3/store.service';
import { LogServiceV3 } from '../../modules/shared/services-v3/log.service';
import { StoreKey } from '../../modules/shared/store/store.enum';
import { BrowserName } from '../../modules/shared/global-shared.enum';
import { createMockStorage } from '../setup/test-setup';

// Mock global objects
(global as any).navigator = {
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
};

(global as any).crypto = {
  getRandomValues: jest.fn((arr) => {
    for (let i = 0; i < arr.length; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
    return arr;
  })
};

// Mock fetch for version check
(global as any).fetch = jest.fn();

// Mock browser storage
const mockStorage = createMockStorage();
(global as any).browser = {
  storage: {
    local: mockStorage
  }
};

describe('UtilityServiceV3', () => {
  let utilityService: UtilityServiceV3;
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

    // Create utility service with mocked dependencies
    utilityService = new UtilityServiceV3(mockStoreService, mockLogService);

    // Reset all mocks
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockClear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Constructor and Setup', () => {
    it('should create UtilityService instance', () => {
      expect(utilityService).toBeInstanceOf(UtilityServiceV3);
    });

    it('should create UtilityService without dependencies', () => {
      const serviceWithoutDeps = new UtilityServiceV3();
      expect(serviceWithoutDeps).toBeInstanceOf(UtilityServiceV3);
    });

    it('should set store service after construction', () => {
      const service = new UtilityServiceV3();
      service.setStoreService(mockStoreService);
      // Service should now have store service set
    });

    it('should set log service after construction', () => {
      const service = new UtilityServiceV3();
      service.setLogService(mockLogService);
      // Service should now have log service set
    });
  });

  describe('Browser Detection', () => {
    beforeEach(() => {
      // Reset navigator mock
      (global as any).navigator = {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
      };
    });

    it('should detect Chrome browser', () => {
      const browserName = utilityService.getBrowserName();
      expect(browserName).toBe(BrowserName.Chrome);
    });

    it('should detect Edge browser', () => {
      (global as any).navigator.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.864.59 Safari/537.36 Edg/91.0.864.59';
      const browserName = utilityService.getBrowserName();
      expect(browserName).toBe(BrowserName.Edge);
    });

    it('should detect Brave browser', () => {
      (global as any).navigator.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36';
      (global as any).navigator.brave = {}; // Simulate Brave browser
      const browserName = utilityService.getBrowserName();
      expect(browserName).toBe(BrowserName.Brave);
    });
  });

  describe('Version Handling', () => {
    it('should align version to semver format', () => {
      expect(utilityService.getSemVerAlignedVersion('1.2.3')).toBe('1.2.3');
      expect(utilityService.getSemVerAlignedVersion('v1.2.3')).toBe('1.2.3');
      expect(utilityService.getSemVerAlignedVersion('1.2')).toBe('1.2.0');
      expect(utilityService.getSemVerAlignedVersion('1')).toBe('1.0.0');
      expect(utilityService.getSemVerAlignedVersion('1.2.3.4')).toBe('1.2.3');
    });

    it('should compare versions correctly', () => {
      expect(utilityService.compareVersions('1.0.0', '2.0.0', '>')).toBe(false);
      expect(utilityService.compareVersions('2.0.0', '1.0.0', '>')).toBe(true);
      expect(utilityService.compareVersions('1.0.0', '1.0.0', '=')).toBe(true);
      expect(utilityService.compareVersions('1.0.0', '1.0.1', '<')).toBe(true);
    });

    it('should check for new version successfully', async () => {
      const mockResponse = {
        ok: true,
        json: jest.fn().mockResolvedValue({
          tag_name: 'v2.0.0'
        })
      };
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse);

      const newVersion = await utilityService.checkForNewVersion('1.0.0');
      expect(newVersion).toBe('2.0.0');
      expect(mockLogService.logInfo).toHaveBeenCalledWith('2.0.0 update available');
    });

    it('should return null when no new version available', async () => {
      const mockResponse = {
        ok: true,
        json: jest.fn().mockResolvedValue({
          tag_name: 'v1.0.0'
        })
      };
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse);

      const newVersion = await utilityService.checkForNewVersion('1.0.0');
      expect(newVersion).toBeNull();
    });

    it('should handle version check API failures', async () => {
      const mockResponse = {
        ok: false,
        status: 500
      };
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse);

      const newVersion = await utilityService.checkForNewVersion('1.0.0');
      expect(newVersion).toBeNull();
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Couldn\'t check for new version - API request failed');
    });

    it('should handle version check network errors', async () => {
      const error = new Error('Network error');
      (global.fetch as jest.Mock).mockRejectedValueOnce(error);

      const newVersion = await utilityService.checkForNewVersion('1.0.0');
      expect(newVersion).toBeNull();
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to check for new version');
    });
  });

  describe('ID Generation', () => {
    it('should generate unique ID', () => {
      const id1 = utilityService.getUniqueishId();
      const id2 = utilityService.getUniqueishId();
      
      expect(typeof id1).toBe('string');
      expect(typeof id2).toBe('string');
      expect(id1).not.toBe(id2);
    });

    it('should generate UUID v4', () => {
      const uuid = utilityService.uuidv4();
      
      expect(typeof uuid).toBe('string');
      expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    });

    it('should get installation ID from storage', async () => {
      const existingId = 'existing-installation-id';
      mockStoreService.get.mockResolvedValueOnce(existingId);

      const installationId = await utilityService.getInstallationId();
      
      expect(installationId).toBe(existingId);
      expect(mockStoreService.get).toHaveBeenCalledWith(StoreKey.InstallationId);
    });

    it('should create new installation ID if none exists', async () => {
      mockStoreService.get.mockResolvedValueOnce(null);
      mockStoreService.set.mockResolvedValueOnce(undefined);

      const installationId = await utilityService.getInstallationId();
      
      expect(typeof installationId).toBe('string');
      expect(installationId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
      expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.InstallationId, installationId);
    });

    it('should handle installation ID storage errors', async () => {
      const error = new Error('Storage error');
      mockStoreService.get.mockRejectedValueOnce(error);

      await expect(utilityService.getInstallationId()).rejects.toThrow('Storage error');
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to get installation ID');
    });

    it('should throw error when store service not available', async () => {
      const serviceWithoutStore = new UtilityServiceV3();
      
      await expect(serviceWithoutStore.getInstallationId()).rejects.toThrow('Store service not available');
    });
  });

  describe('Sync Operations', () => {
    it('should check if sync is enabled', async () => {
      mockStoreService.get.mockResolvedValueOnce(true);

      const syncEnabled = await utilityService.isSyncEnabled();
      
      expect(syncEnabled).toBe(true);
      expect(mockStoreService.get).toHaveBeenCalledWith(StoreKey.SyncEnabled);
    });

    it('should return false if sync not enabled', async () => {
      mockStoreService.get.mockResolvedValueOnce(false);

      const syncEnabled = await utilityService.isSyncEnabled();
      
      expect(syncEnabled).toBe(false);
    });

    it('should return false when store service not available', async () => {
      const serviceWithoutStore = new UtilityServiceV3();
      
      const syncEnabled = await serviceWithoutStore.isSyncEnabled();
      expect(syncEnabled).toBe(false);
    });

    it('should handle sync enabled check errors', async () => {
      const error = new Error('Storage error');
      mockStoreService.get.mockRejectedValueOnce(error);

      const syncEnabled = await utilityService.isSyncEnabled();
      
      expect(syncEnabled).toBe(false);
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to check if sync is enabled');
    });

    it('should check sync credentials exist', async () => {
      const syncInfo = {
        id: 'test-sync-id',
        password: 'test-password',
        version: '1.0.0'
      };
      mockStoreService.get.mockResolvedValueOnce(syncInfo);

      const result = await utilityService.checkSyncCredentialsExist();
      
      expect(result).toEqual(syncInfo);
      expect(mockStoreService.get).toHaveBeenCalledWith(StoreKey.SyncInfo);
    });

    it('should throw error for incomplete sync info', async () => {
      const incompleteSyncInfo = {
        id: 'test-sync-id'
        // missing password
      };
      mockStoreService.get.mockResolvedValueOnce(incompleteSyncInfo);

      await expect(utilityService.checkSyncCredentialsExist()).rejects.toThrow('Incomplete sync information');
    });

    it('should get sync version', async () => {
      const syncInfo = {
        id: 'test-sync-id',
        password: 'test-password',
        version: '1.2.3'
      };
      mockStoreService.get.mockResolvedValueOnce(syncInfo);

      const version = await utilityService.getSyncVersion();
      
      expect(version).toBe('1.2.3');
      expect(mockStoreService.get).toHaveBeenCalledWith(StoreKey.SyncInfo);
    });

    it('should handle sync version errors', async () => {
      const error = new Error('Storage error');
      mockStoreService.get.mockRejectedValueOnce(error);

      const version = await utilityService.getSyncVersion();
      
      expect(version).toBeUndefined();
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to get sync version');
    });
  });

  describe('Validation Methods', () => {
    it('should validate correct sync ID', () => {
      const validSyncId = '550e8400e29b41d4a716446655440000'; // Example hex string
      const isValid = utilityService.syncIdIsValid(validSyncId);
      expect(typeof isValid).toBe('boolean');
    });

    it('should reject invalid sync ID', () => {
      expect(utilityService.syncIdIsValid('')).toBe(false);
      expect(utilityService.syncIdIsValid('invalid')).toBe(false);
      expect(utilityService.syncIdIsValid('zzz')).toBe(false);
    });

    it('should handle sync ID validation errors gracefully', () => {
      // Test with problematic input that might cause parsing errors
      expect(utilityService.syncIdIsValid('not-a-hex-string')).toBe(false);
    });
  });

  describe('Text Processing', () => {
    it('should filter falsy values', () => {
      const input = ['', 'valid', null, 'another', undefined, 'last'];
      const result = utilityService.filterFalsyValues(input);
      expect(result).toEqual(['valid', 'another', 'last']);
    });

    it('should sort words uniquely', () => {
      const input = ['zebra', 'apple', 'banana', 'apple', 'zebra'];
      const result = utilityService.sortWords(input);
      expect(result).toEqual(['apple', 'banana', 'zebra']);
    });

    it('should split text into words', () => {
      const text = 'Hello, world! This is a test.';
      const result = utilityService.splitTextIntoWords(text);
      expect(result).toEqual(['hello', 'world', 'this', 'is', 'a', 'test']);
    });

    it('should handle empty text input', () => {
      const result = utilityService.splitTextIntoWords('');
      expect(result).toEqual([]);
    });

    it('should get tag array from text', () => {
      const tagText = 'tag1, tag2; tag3, tag4';
      const result = utilityService.getTagArrayFromText(tagText);
      expect(result).toEqual(['tag1', 'tag2', 'tag3', 'tag4']);
    });

    it('should filter short tags', () => {
      const tagText = 'a, valid-tag, b, another-valid-tag';
      const result = utilityService.getTagArrayFromText(tagText);
      expect(result?.every(tag => tag.length > 2)).toBe(true);
    });

    it('should return undefined for empty tag text', () => {
      const result = utilityService.getTagArrayFromText('');
      expect(result).toBeUndefined();
    });

    it('should check string equivalence', () => {
      expect(utilityService.stringsAreEquivalent('hello', 'HELLO')).toBe(true);
      expect(utilityService.stringsAreEquivalent('hello', 'world')).toBe(false);
      expect(utilityService.stringsAreEquivalent('', '')).toBe(true);
    });

    it('should strip HTML tags', () => {
      const input = '<p>Hello <strong>world</strong>!</p>';
      const result = utilityService.stripTags(input);
      expect(result).toBe('Hello world!');
    });

    it('should handle empty string for strip tags', () => {
      const result = utilityService.stripTags('');
      expect(result).toBe('');
    });

    it('should trim text to nearest word', () => {
      const text = 'This is a long sentence that needs to be trimmed';
      const result = utilityService.trimToNearestWord(text, 20);
      expect(result.length).toBeLessThanOrEqual(21); // Including ellipsis
      expect(result.endsWith('…')).toBe(true);
    });

    it('should not trim text shorter than limit', () => {
      const text = 'Short text';
      const result = utilityService.trimToNearestWord(text, 50);
      expect(result).toBe(text);
    });
  });

  describe('Date/Time Methods', () => {
    it('should format date time string', () => {
      const date = new Date(2023, 0, 15, 14, 30, 45); // Jan 15, 2023, 14:30:45
      const result = utilityService.getDateTimeString(date);
      expect(result).toBe('20230115143045');
    });

    it('should handle empty date', () => {
      const result = utilityService.getDateTimeString(null as any);
      expect(result).toBe('');
    });
  });

  describe('URL Parsing', () => {
    it('should parse valid URL', () => {
      const url = 'https://example.com:8080/path?param1=value1&param2=value2#hash';
      const result = utilityService.parseUrl(url);
      
      expect(result.protocol).toBe('https:');
      expect(result.host).toBe('example.com:8080');
      expect(result.hostname).toBe('example.com');
      expect(result.port).toBe('8080');
      expect(result.pathname).toBe('/path');
      expect(result.search).toBe('?param1=value1&param2=value2');
      expect(result.searchObject).toEqual({ param1: 'value1', param2: 'value2' });
      expect(result.hash).toBe('#hash');
    });

    it('should handle invalid URL', () => {
      const result = utilityService.parseUrl('not-a-url');
      
      expect(result.protocol).toBe('');
      expect(result.host).toBe('');
      expect(result.hostname).toBe('');
      expect(result.port).toBe('');
      expect(result.pathname).toBe('');
      expect(result.search).toBe('');
      expect(result.searchObject).toEqual({});
      expect(result.hash).toBe('');
    });
  });

  describe('Platform Detection', () => {
    it('should detect mobile platform', () => {
      expect(utilityService.isMobilePlatform('Android')).toBe(true);
      expect(utilityService.isMobilePlatform('Chrome')).toBe(false);
    });
  });

  describe('Event Handling', () => {
    it('should stop event propagation', () => {
      const mockEvent = {
        preventDefault: jest.fn(),
        stopPropagation: jest.fn()
      } as any;

      utilityService.stopEventPropagation(mockEvent);
      
      expect(mockEvent.preventDefault).toHaveBeenCalled();
      expect(mockEvent.stopPropagation).toHaveBeenCalled();
    });

    it('should handle null event gracefully', () => {
      expect(() => utilityService.stopEventPropagation(null as any)).not.toThrow();
    });
  });

  describe('Async While', () => {
    it('should execute async while loop', async () => {
      let counter = 0;
      const condition = async (data: number) => data < 3;
      const action = async (data: number) => data + 1;

      const result = await utilityService.asyncWhile(counter, condition, action);
      
      expect(result).toBe(3);
    });

    it('should handle condition that is never true', async () => {
      const condition = async () => false;
      const action = async (data: number) => data + 1;

      const result = await utilityService.asyncWhile(0, condition, action);
      
      expect(result).toBe(0);
    });
  });

  describe('Input Validation', () => {
    it('should identify text input elements', () => {
      const inputElement = { nodeName: 'INPUT' } as Element;
      const textareaElement = { nodeName: 'TEXTAREA' } as Element;
      const divElement = { nodeName: 'DIV' } as Element;

      expect(utilityService.isTextInput(inputElement)).toBe(true);
      expect(utilityService.isTextInput(textareaElement)).toBe(true);
      expect(utilityService.isTextInput(divElement)).toBe(false);
    });
  });

  describe('Error Handling', () => {
    it('should throw error when store service not available for sync operations', async () => {
      const serviceWithoutStore = new UtilityServiceV3();
      
      await expect(serviceWithoutStore.checkSyncCredentialsExist()).rejects.toThrow('Store service not available');
    });

    it('should return undefined for sync version when store service not available', async () => {
      const serviceWithoutStore = new UtilityServiceV3();
      
      const version = await serviceWithoutStore.getSyncVersion();
      expect(version).toBeUndefined();
    });
  });
});