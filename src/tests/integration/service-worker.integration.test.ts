/**
 * Integration tests for Service Worker V3
 * Tests the complete service worker initialization and message handling
 */

import { ServiceContainerV3 } from '../../modules/shared/services-v3/service-container';
import { MessageCommand } from '../../modules/shared/global-shared.enum';
import { createMockStorage } from '../setup/test-setup';

// Mock the service worker global environment
const mockServiceWorkerGlobal = {
  addEventListener: jest.fn(),
  clients: {
    claim: jest.fn().mockResolvedValue(undefined)
  }
};

(global as any).self = mockServiceWorkerGlobal;

// Mock browser APIs
const mockStorage = createMockStorage();
(global as any).browser = {
  storage: {
    local: mockStorage
  },
  runtime: {
    getManifest: jest.fn(() => ({
      version: '1.6.0',
      version_name: '1.6.0'
    })),
    onInstalled: {
      addListener: jest.fn()
    },
    onStartup: {
      addListener: jest.fn()
    },
    onMessage: {
      addListener: jest.fn()
    }
  },
  action: {
    setIcon: jest.fn(),
    setTitle: jest.fn(),
    getTitle: jest.fn(() => Promise.resolve('xBrowserSync'))
  },
  bookmarks: {
    getTree: jest.fn(() => Promise.resolve([]))
  },
  alarms: {
    create: jest.fn(),
    clear: jest.fn(),
    onAlarm: {
      addListener: jest.fn()
    }
  },
  notifications: {
    create: jest.fn(),
    onClicked: {
      addListener: jest.fn()
    },
    onClosed: {
      addListener: jest.fn()
    }
  },
  downloads: {
    download: jest.fn(),
    onChanged: {
      addListener: jest.fn(),
      removeListener: jest.fn()
    }
  }
};

describe('Service Worker Integration Tests', () => {
  let container: ServiceContainerV3;

  beforeEach(() => {
    container = ServiceContainerV3.getInstance();
    
    // Reset container
    container['services'].clear();
    container['initialized'] = false;
    container['initializing'] = false;
    
    // Reset storage
    mockStorage.clear();
    jest.clearAllMocks();
  });

  afterEach(async () => {
    if (container.isInitialized()) {
      await container.shutdown();
    }
  });

  describe('Service Worker Initialization', () => {
    it('should initialize complete service ecosystem', async () => {
      // Initialize the service container (simulating service worker startup)
      await container.initializeServices();
      
      // Verify all core services are available
      expect(container.isInitialized()).toBe(true);
      expect(container.getServiceNames()).toEqual(
        expect.arrayContaining([
          'log', 'store', 'platform', 'utility', 'settings',
          'network', 'sync', 'telemetry', 'upgrade', 'backupRestore',
          'bookmark', 'bookmarkHelper', 'bookmarkIdMapper', 'alert'
        ])
      );
    });

    it('should maintain service relationships', async () => {
      await container.initializeServices();
      
      const logService = container.getService('log');
      const storeService = container.getService('store');
      
      // Test that services can interact with each other
      await logService.logInfo('Integration test message');
      await logService.flush();
      
      const logs = await logService.getLogEntries();
      expect(logs.some((log: any) => log.message.includes('Integration test'))).toBe(true);
    });

    it('should handle service worker lifecycle events', async () => {
      await container.initializeServices();
      
      // Simulate install event
      const installHandler = mockServiceWorkerGlobal.addEventListener.mock.calls
        .find(call => call[0] === 'install')?.[1];
      
      if (installHandler) {
        const mockEvent = {
          waitUntil: jest.fn()
        };
        
        installHandler(mockEvent);
        expect(mockEvent.waitUntil).toHaveBeenCalled();
      }
    });
  });

  describe('Message Handling Integration', () => {
    beforeEach(async () => {
      await container.initializeServices();
    });

    it('should handle sync-related messages', async () => {
      const syncService = container.getService('sync');
      
      // Test sync enable
      await expect(syncService.enableSync()).resolves.toBeUndefined();
      
      // Test sync queue
      await expect(syncService.queueSync({ type: 'local' })).resolves.toBeUndefined();
      
      // Test sync status
      expect(syncService.getCurrentSync()).toBeNull();
      expect(syncService.getSyncQueueLength()).toBe(0);
    });

    it('should handle storage-related operations', async () => {
      const storeService = container.getService('store');
      const settingsService = container.getService('settings');
      
      // Test settings persistence through store
      await settingsService.darkModeEnabled(true);
      const darkMode = await settingsService.darkModeEnabled();
      expect(darkMode).toBe(true);
      
      // Verify data is in storage
      const storedValue = await storeService.get('darkModeEnabled');
      expect(storedValue).toBe(true);
    });

    it('should handle platform operations', async () => {
      const platformService = container.getService('platform');
      
      // Test version retrieval
      const version = await platformService.getAppVersion();
      expect(version).toBe('1.6.0');
      
      // Test interface refresh
      await platformService.refreshNativeInterface(true);
      expect(browser.action.setIcon).toHaveBeenCalledWith({
        path: 'assets/synced.png'
      });
    });

    it('should handle utility operations', async () => {
      const utilityService = container.getService('utility');
      
      // Test ID generation
      const id = utilityService.getUniqueishId();
      expect(typeof id).toBe('string');
      expect(id.length).toBeGreaterThan(0);
      
      // Test version comparison
      const isNewer = utilityService.compareVersions('1.7.0', '1.6.0', '>');
      expect(isNewer).toBe(true);
    });
  });

  describe('Error Handling Integration', () => {
    beforeEach(async () => {
      await container.initializeServices();
    });

    it('should handle service errors gracefully', async () => {
      const logService = container.getService('log');
      
      // Test error logging doesn't crash the system
      const testError = new Error('Integration test error');
      await expect(logService.logError(testError)).resolves.toBeUndefined();
      
      // Verify system remains functional
      await expect(logService.logInfo('System still working')).resolves.toBeUndefined();
    });

    it('should handle storage errors gracefully', async () => {
      const storeService = container.getService('store');
      
      // Mock storage to fail
      mockStorage.set.mockRejectedValueOnce(new Error('Storage full'));
      
      // Operation should handle error gracefully
      await expect(storeService.set('testKey', 'testValue')).rejects.toThrow('Storage full');
      
      // But subsequent operations should work
      mockStorage.set.mockResolvedValueOnce(undefined);
      await expect(storeService.set('testKey2', 'testValue2')).resolves.toBeUndefined();
    });

    it('should recover from service failures', async () => {
      // Simulate service failure and recovery
      await container.shutdown();
      expect(container.isInitialized()).toBe(false);
      
      // Restart should work
      await container.initializeServices();
      expect(container.isInitialized()).toBe(true);
      
      // Services should be functional
      const logService = container.getService('log');
      await expect(logService.logInfo('Recovery test')).resolves.toBeUndefined();
    });
  });

  describe('Performance and Resource Management', () => {
    beforeEach(async () => {
      await container.initializeServices();
    });

    it('should manage memory efficiently', async () => {
      const debugInfo = container.getDebugInfo();
      
      expect(debugInfo).toHaveProperty('memoryUsage');
      expect(typeof debugInfo.memoryUsage.used).toBe('number');
      expect(typeof debugInfo.memoryUsage.total).toBe('number');
      expect(typeof debugInfo.memoryUsage.limit).toBe('number');
    });

    it('should handle concurrent operations', async () => {
      const logService = container.getService('log');
      const storeService = container.getService('store');
      
      // Perform multiple concurrent operations
      const operations = [
        logService.logInfo('Concurrent 1'),
        logService.logInfo('Concurrent 2'),
        storeService.set('key1', 'value1'),
        storeService.set('key2', 'value2'),
        logService.logWarning('Concurrent warning')
      ];
      
      await expect(Promise.all(operations)).resolves.toBeDefined();
      
      // Verify all operations completed
      const logs = await logService.getLogEntries();
      expect(logs.length).toBeGreaterThan(0);
      
      const value1 = await storeService.get('key1');
      const value2 = await storeService.get('key2');
      expect(value1).toBe('value1');
      expect(value2).toBe('value2');
    });

    it('should handle service worker persistence', async () => {
      const storeService = container.getService('store');
      
      // Store some data
      await storeService.set('persistentKey', 'persistentValue');
      
      // Simulate service worker restart
      await container.shutdown();
      await container.initializeServices();
      
      // Data should still be available
      const newStoreService = container.getService('store');
      const value = await newStoreService.get('persistentKey');
      expect(value).toBe('persistentValue');
    });
  });

  describe('Health Monitoring', () => {
    beforeEach(async () => {
      await container.initializeServices();
    });

    it('should provide comprehensive health status', async () => {
      const health = await container.healthCheck();
      
      expect(health).toHaveProperty('healthy');
      expect(health).toHaveProperty('services');
      expect(health).toHaveProperty('errors');
      
      expect(typeof health.healthy).toBe('boolean');
      expect(Array.isArray(health.errors)).toBe(true);
    });

    it('should detect service degradation', async () => {
      // Mock store service to fail validation
      const storeService = container.getService('store');
      jest.spyOn(storeService, 'validateStore').mockResolvedValueOnce(false);
      
      const health = await container.healthCheck();
      
      expect(health.healthy).toBe(false);
      expect(health.services.store).toBe(false);
      expect(health.errors.length).toBeGreaterThan(0);
    });

    it('should provide detailed debugging information', () => {
      const status = container.getInitializationStatus();
      const debug = container.getDebugInfo();
      
      // Status information
      expect(status.initialized).toBe(true);
      expect(status.serviceCount).toBeGreaterThan(10);
      expect(status.services.length).toBeGreaterThan(10);
      
      // Debug information
      expect(debug.initialized).toBe(true);
      expect(debug.serviceCount).toBe(status.serviceCount);
      expect(debug.services).toEqual(status.services);
    });
  });
});

describe('Service Worker Event Simulation', () => {
  let container: ServiceContainerV3;

  beforeEach(async () => {
    container = ServiceContainerV3.getInstance();
    container['services'].clear();
    container['initialized'] = false;
    container['initializing'] = false;
    mockStorage.clear();
    jest.clearAllMocks();
    
    await container.initializeServices();
  });

  afterEach(async () => {
    await container.shutdown();
  });

  it('should handle browser extension lifecycle events', async () => {
    // Simulate extension install
    const upgradeService = container.getService('upgrade');
    const isUpgradeRequired = await upgradeService.checkIfUpgradeRequired('1.6.0');
    expect(isUpgradeRequired).toBe(false);
    
    // Simulate setting last upgrade version
    await upgradeService.setLastUpgradeVersion('1.6.0');
    
    // Should complete without errors
    expect(container.isInitialized()).toBe(true);
  });

  it('should handle alarm events', async () => {
    const backupService = container.getService('backupRestore');
    
    // Simulate alarm for auto backup
    await expect(backupService.runAutoBackUp()).resolves.toBeUndefined();
  });

  it('should handle bookmark operations', async () => {
    const bookmarkService = container.getService('bookmark');
    
    // Simulate getting bookmarks
    const bookmarks = await bookmarkService.getNativeBookmarksAsBookmarks();
    expect(Array.isArray(bookmarks)).toBe(true);
    
    // Simulate enabling/disabling event listeners
    await expect(bookmarkService.enableEventListeners()).resolves.toBeUndefined();
    await expect(bookmarkService.disableEventListeners()).resolves.toBeUndefined();
  });

  it('should handle telemetry operations', async () => {
    const telemetryService = container.getService('telemetry');
    const settingsService = container.getService('settings');
    
    // Enable telemetry
    await settingsService.telemetryEnabled(true);
    
    // Submit telemetry
    await expect(telemetryService.submitTelemetry()).resolves.toBeUndefined();
  });
});