/**
 * Unit tests for ServiceContainer V3
 */

import { ServiceContainerV3, ServiceError } from '../../modules/shared/services-v3/service-container';
import { LogServiceV3 } from '../../modules/shared/services-v3/log.service';
import { StoreServiceV3 } from '../../modules/shared/services-v3/store.service';
import { PlatformServiceV3 } from '../../modules/shared/services-v3/platform.service';
import { UtilityServiceV3 } from '../../modules/shared/services-v3/utility.service';
import { SettingsServiceV3 } from '../../modules/shared/services-v3/settings.service';
import { createMockStorage } from '../setup/test-setup';

// Mock browser storage
const mockStorage = createMockStorage();
(global as any).browser = {
  storage: {
    local: mockStorage
  },
  bookmarks: {
    getTree: jest.fn().mockResolvedValue([])
  }
};

describe('ServiceContainerV3', () => {
  let container: ServiceContainerV3;

  beforeEach(() => {
    // Get fresh instance for each test
    container = ServiceContainerV3.getInstance();
    
    // Reset container state
    container['services'].clear();
    container['initialized'] = false;
    container['initializing'] = false;

    // Reset storage
    mockStorage.clear();
    jest.clearAllMocks();
  });

  afterEach(async () => {
    // Clean shutdown after each test
    if (container.isInitialized()) {
      await container.shutdown();
    }
  });

  describe('Singleton Pattern', () => {
    it('should return same instance', () => {
      const instance1 = ServiceContainerV3.getInstance();
      const instance2 = ServiceContainerV3.getInstance();
      
      expect(instance1).toBe(instance2);
    });

    it('should maintain state across getInstance calls', async () => {
      const instance1 = ServiceContainerV3.getInstance();
      await instance1.initializeServices();
      
      const instance2 = ServiceContainerV3.getInstance();
      expect(instance2.isInitialized()).toBe(true);
    });
  });

  describe('Service Registration and Retrieval', () => {
    it('should register and retrieve services', () => {
      const mockService = { test: 'value' };
      
      container.setService('testService', mockService);
      
      expect(container.hasService('testService')).toBe(true);
      expect(container.getService('testService')).toBe(mockService);
    });

    it('should throw error for non-existent service', () => {
      expect(() => container.getService('nonExistent')).toThrow(
        "Service 'nonExistent' not found. Make sure it's registered and initialized."
      );
    });

    it('should return list of service names', () => {
      container.setService('service1', {});
      container.setService('service2', {});
      
      const names = container.getServiceNames();
      expect(names).toContain('service1');
      expect(names).toContain('service2');
      expect(names).toHaveLength(2);
    });
  });

  describe('Service Initialization', () => {
    it('should initialize all core services in correct order', async () => {
      await container.initializeServices();
      
      expect(container.isInitialized()).toBe(true);
      expect(container.hasService('log')).toBe(true);
      expect(container.hasService('store')).toBe(true);
      expect(container.hasService('platform')).toBe(true);
      expect(container.hasService('utility')).toBe(true);
      expect(container.hasService('settings')).toBe(true);
    });

    it('should initialize placeholder services', async () => {
      await container.initializeServices();
      
      expect(container.hasService('network')).toBe(true);
      expect(container.hasService('sync')).toBe(true);
      expect(container.hasService('telemetry')).toBe(true);
      expect(container.hasService('upgrade')).toBe(true);
      expect(container.hasService('backupRestore')).toBe(true);
      expect(container.hasService('bookmark')).toBe(true);
    });

    it('should wire up service dependencies', async () => {
      await container.initializeServices();
      
      const logService = container.getService<LogServiceV3>('log');
      const storeService = container.getService<StoreServiceV3>('store');
      
      // LogService should have StoreService wired up
      // This is tested indirectly by verifying log persistence works
      expect(storeService.isInitialized()).toBe(true);
    });

    it('should not initialize twice', async () => {
      await container.initializeServices();
      const firstServiceCount = container.getServiceNames().length;
      
      await container.initializeServices();
      const secondServiceCount = container.getServiceNames().length;
      
      expect(firstServiceCount).toBe(secondServiceCount);
    });

    it('should prevent concurrent initialization', async () => {
      const promise1 = container.initializeServices();
      const promise2 = container.initializeServices();
      
      await expect(promise2).rejects.toThrow('Services are already being initialized');
      await promise1;
    });

    it('should handle initialization errors', async () => {
      // Mock store initialization to fail
      jest.spyOn(StoreServiceV3.prototype, 'init').mockRejectedValueOnce(new Error('Init failed'));
      
      await expect(container.initializeServices()).rejects.toThrow('Service initialization failed');
      expect(container.isInitialized()).toBe(false);
    });

    it('should log initialization progress', async () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      
      await container.initializeServices();
      
      expect(consoleSpy).toHaveBeenCalledWith('🚀 Initializing xBrowserSync V3 services...');
      expect(consoleSpy).toHaveBeenCalledWith('✅ xBrowserSync V3 service container ready');
      
      consoleSpy.mockRestore();
    });
  });

  describe('Service Types and Functionality', () => {
    beforeEach(async () => {
      await container.initializeServices();
    });

    it('should provide working LogService', async () => {
      const logService = container.getService<LogServiceV3>('log');
      
      expect(logService).toBeInstanceOf(LogServiceV3);
      await expect(logService.logInfo('Test message')).resolves.toBeUndefined();
    });

    it('should provide working StoreService', async () => {
      const storeService = container.getService<StoreServiceV3>('store');
      
      expect(storeService).toBeInstanceOf(StoreServiceV3);
      expect(storeService.isInitialized()).toBe(true);
      
      await storeService.set('testKey', 'testValue');
      const value = await storeService.get('testKey');
      expect(value).toBe('testValue');
    });

    it('should provide working PlatformService', async () => {
      const platformService = container.getService<PlatformServiceV3>('platform');
      
      expect(platformService).toBeInstanceOf(PlatformServiceV3);
      expect(platformService.platformName).toBe('chromium');
      
      const version = await platformService.getAppVersion();
      expect(typeof version).toBe('string');
    });

    it('should provide working UtilityService', () => {
      const utilityService = container.getService<UtilityServiceV3>('utility');
      
      expect(utilityService).toBeInstanceOf(UtilityServiceV3);
      
      const id = utilityService.getUniqueishId();
      expect(typeof id).toBe('string');
      expect(id.length).toBeGreaterThan(0);
    });

    it('should provide working SettingsService', async () => {
      const settingsService = container.getService<SettingsServiceV3>('settings');
      
      expect(settingsService).toBeInstanceOf(SettingsServiceV3);
      
      const darkMode = await settingsService.darkModeEnabled();
      expect(typeof darkMode).toBe('boolean');
    });
  });

  describe('Placeholder Services', () => {
    beforeEach(async () => {
      await container.initializeServices();
    });

    it('should provide network service with basic functionality', async () => {
      const networkService = container.getService('network');
      
      expect(typeof networkService.isNetworkConnectionError).toBe('function');
      expect(typeof networkService.checkNetworkConnection).toBe('function');
      
      const isNetworkError = networkService.isNetworkConnectionError(new Error('network failed'));
      expect(typeof isNetworkError).toBe('boolean');
    });

    it('should provide sync service with placeholder methods', async () => {
      const syncService = container.getService('sync');
      
      expect(typeof syncService.enableSync).toBe('function');
      expect(typeof syncService.disableSync).toBe('function');
      expect(typeof syncService.executeSync).toBe('function');
      expect(typeof syncService.queueSync).toBe('function');
      expect(typeof syncService.getCurrentSync).toBe('function');
      expect(typeof syncService.getSyncQueueLength).toBe('function');
      
      // Should not throw when called
      await expect(syncService.enableSync()).resolves.toBeUndefined();
      expect(syncService.getCurrentSync()).toBeNull();
      expect(syncService.getSyncQueueLength()).toBe(0);
    });

    it('should provide telemetry service', async () => {
      const telemetryService = container.getService('telemetry');
      
      expect(typeof telemetryService.submitTelemetry).toBe('function');
      await expect(telemetryService.submitTelemetry()).resolves.toBeUndefined();
    });

    it('should provide upgrade service', async () => {
      const upgradeService = container.getService('upgrade');
      
      expect(typeof upgradeService.checkIfUpgradeRequired).toBe('function');
      expect(typeof upgradeService.setLastUpgradeVersion).toBe('function');
      expect(typeof upgradeService.upgrade).toBe('function');
      
      const upgradeRequired = await upgradeService.checkIfUpgradeRequired('1.6.0');
      expect(upgradeRequired).toBe(false);
    });

    it('should provide bookmark service', async () => {
      const bookmarkService = container.getService('bookmark');
      
      expect(typeof bookmarkService.getNativeBookmarksAsBookmarks).toBe('function');
      expect(typeof bookmarkService.enableEventListeners).toBe('function');
      expect(typeof bookmarkService.disableEventListeners).toBe('function');
      
      const bookmarks = await bookmarkService.getNativeBookmarksAsBookmarks();
      expect(Array.isArray(bookmarks)).toBe(true);
    });
  });

  describe('Health Check', () => {
    beforeEach(async () => {
      await container.initializeServices();
    });

    it('should perform health check on services', async () => {
      const health = await container.healthCheck();
      
      expect(health).toHaveProperty('healthy');
      expect(health).toHaveProperty('services');
      expect(health).toHaveProperty('errors');
      
      expect(typeof health.healthy).toBe('boolean');
      expect(Array.isArray(health.errors)).toBe(true);
    });

    it('should detect unhealthy services', async () => {
      // Mock store service to fail validation
      const storeService = container.getService<StoreServiceV3>('store');
      jest.spyOn(storeService, 'validateStore').mockResolvedValueOnce(false);
      
      const health = await container.healthCheck();
      
      expect(health.healthy).toBe(false);
      expect(health.services.store).toBe(false);
      expect(health.errors.length).toBeGreaterThan(0);
    });

    it('should handle health check errors', async () => {
      // Mock store service to throw error
      const storeService = container.getService<StoreServiceV3>('store');
      jest.spyOn(storeService, 'validateStore').mockRejectedValueOnce(new Error('Validation failed'));
      
      const health = await container.healthCheck();
      
      expect(health.healthy).toBe(false);
      expect(health.errors.length).toBeGreaterThan(0);
    });
  });

  describe('Debug and Status', () => {
    it('should provide initialization status', () => {
      const status = container.getInitializationStatus();
      
      expect(status).toHaveProperty('initialized');
      expect(status).toHaveProperty('initializing');
      expect(status).toHaveProperty('serviceCount');
      expect(status).toHaveProperty('services');
      
      expect(typeof status.initialized).toBe('boolean');
      expect(typeof status.initializing).toBe('boolean');
      expect(typeof status.serviceCount).toBe('number');
      expect(Array.isArray(status.services)).toBe(true);
    });

    it('should provide debug information', async () => {
      await container.initializeServices();
      
      const debug = container.getDebugInfo();
      
      expect(debug).toHaveProperty('initialized', true);
      expect(debug).toHaveProperty('serviceCount');
      expect(debug).toHaveProperty('services');
      expect(debug).toHaveProperty('memoryUsage');
      
      expect(debug.serviceCount).toBeGreaterThan(0);
      expect(Array.isArray(debug.services)).toBe(true);
    });

    it('should provide memory usage information', () => {
      const debug = container.getDebugInfo();
      
      expect(debug.memoryUsage).toHaveProperty('used');
      expect(debug.memoryUsage).toHaveProperty('total');
      expect(debug.memoryUsage).toHaveProperty('limit');
    });
  });

  describe('Lifecycle Management', () => {
    it('should shutdown gracefully', async () => {
      await container.initializeServices();
      const logService = container.getService<LogServiceV3>('log');
      
      // Spy on log service flush method
      const flushSpy = jest.spyOn(logService, 'flush').mockResolvedValue();
      
      await container.shutdown();
      
      expect(container.isInitialized()).toBe(false);
      expect(container.getServiceNames()).toHaveLength(0);
      expect(flushSpy).toHaveBeenCalled();
    });

    it('should handle shutdown errors gracefully', async () => {
      await container.initializeServices();
      const logService = container.getService<LogServiceV3>('log');
      
      // Mock flush to fail
      jest.spyOn(logService, 'flush').mockRejectedValueOnce(new Error('Flush failed'));
      
      // Should not throw
      await expect(container.shutdown()).resolves.toBeUndefined();
    });

    it('should restart services', async () => {
      await container.initializeServices();
      const originalServiceCount = container.getServiceNames().length;
      
      await container.restart();
      
      expect(container.isInitialized()).toBe(true);
      expect(container.getServiceNames().length).toBe(originalServiceCount);
    });

    it('should handle restart with options', async () => {
      await container.initializeServices();
      
      await container.restart({ enableLogging: true });
      
      expect(container.isInitialized()).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should create ServiceError instances', () => {
      const error = new ServiceError('Test error', 'TEST_CODE', { detail: 'info' });
      
      expect(error).toBeInstanceOf(Error);
      expect(error).toBeInstanceOf(ServiceError);
      expect(error.message).toBe('Test error');
      expect(error.code).toBe('TEST_CODE');
      expect(error.details).toEqual({ detail: 'info' });
    });

    it('should handle service initialization failures gracefully', async () => {
      // Mock console.error to prevent noise in test output
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();
      
      // Mock StoreService constructor to throw
      jest.spyOn(StoreServiceV3.prototype, 'init').mockImplementationOnce(() => {
        throw new Error('Catastrophic failure');
      });
      
      await expect(container.initializeServices()).rejects.toThrow();
      expect(container.isInitialized()).toBe(false);
      
      consoleErrorSpy.mockRestore();
    });
  });

  describe('Service Dependencies', () => {
    beforeEach(async () => {
      await container.initializeServices();
    });

    it('should properly wire LogService with StoreService', async () => {
      const logService = container.getService<LogServiceV3>('log');
      const storeService = container.getService<StoreServiceV3>('store');
      
      // Log a message which should persist to store
      await logService.logInfo('Dependency test');
      
      // Flush to ensure persistence
      await logService.flush();
      
      // Verify it was stored
      const logs = await logService.getLogEntries();
      expect(logs.some(log => log.message.includes('Dependency test'))).toBe(true);
    });

    it('should properly wire UtilityService with dependencies', async () => {
      const utilityService = container.getService<UtilityServiceV3>('utility');
      
      // Test sync enabled check (depends on StoreService)
      const syncEnabled = await utilityService.isSyncEnabled();
      expect(typeof syncEnabled).toBe('boolean');
    });

    it('should properly wire SettingsService with dependencies', async () => {
      const settingsService = container.getService<SettingsServiceV3>('settings');
      
      // Test setting a value (depends on StoreService and LogService)
      await settingsService.darkModeEnabled(true);
      const darkMode = await settingsService.darkModeEnabled();
      
      expect(darkMode).toBe(true);
    });
  });
});