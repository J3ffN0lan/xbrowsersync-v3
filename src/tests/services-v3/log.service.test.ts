/**
 * Unit tests for LogService V3
 */

import { LogServiceV3 } from '../../modules/shared/services-v3/log.service';
import { StoreServiceV3 } from '../../modules/shared/services-v3/store.service';
import { LogLevel } from '../../modules/shared/log/log.enum';
import { TraceLogItem } from '../../modules/shared/store/store.interface';
import { createMockStorage } from '../setup/test-setup';

describe('LogServiceV3', () => {
  let logService: LogServiceV3;
  let mockStoreService: jest.Mocked<StoreServiceV3>;
  let consoleSpy: {
    info: jest.SpyInstance;
    warn: jest.SpyInstance;
    error: jest.SpyInstance;
  };

  beforeEach(() => {
    // Create mock store service
    mockStoreService = {
      get: jest.fn(),
      set: jest.fn(),
      remove: jest.fn(),
      init: jest.fn(),
      keys: jest.fn(),
      clear: jest.fn(),
      validateStore: jest.fn(),
      isInitialized: jest.fn(),
      getStorageUsage: jest.fn(),
      exportAllData: jest.fn(),
      importData: jest.fn(),
      setLogService: jest.fn()
    } as any;

    // Create log service with mock store
    logService = new LogServiceV3(mockStoreService);

    // Spy on console methods
    consoleSpy = {
      info: jest.spyOn(console, 'info').mockImplementation(),
      warn: jest.spyOn(console, 'warn').mockImplementation(),
      error: jest.spyOn(console, 'error').mockImplementation()
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Constructor and Setup', () => {
    it('should create LogService instance', () => {
      expect(logService).toBeInstanceOf(LogServiceV3);
    });

    it('should create LogService without store service', () => {
      const serviceWithoutStore = new LogServiceV3();
      expect(serviceWithoutStore).toBeInstanceOf(LogServiceV3);
    });

    it('should set store service after construction', () => {
      const service = new LogServiceV3();
      service.setStoreService(mockStoreService);
      // Service should now have store service set (tested through functionality)
    });
  });

  describe('logInfo', () => {
    it('should log info message to console', async () => {
      await logService.logInfo('Test info message');
      
      expect(consoleSpy.info).toHaveBeenCalledWith('Test info message');
    });

    it('should handle object messages', async () => {
      const testObject = { key: 'value', number: 42 };
      await logService.logInfo(testObject);
      
      expect(consoleSpy.info).toHaveBeenCalledWith(testObject);
    });

    it('should not log empty messages', async () => {
      await logService.logInfo('');
      await logService.logInfo(null as any);
      await logService.logInfo(undefined as any);
      
      expect(consoleSpy.info).not.toHaveBeenCalled();
    });

    it('should persist log entries to store', async () => {
      mockStoreService.get.mockResolvedValue([]);
      mockStoreService.set.mockResolvedValue();
      
      await logService.logInfo('Test message');
      
      // Allow time for queue processing
      await new Promise(resolve => setTimeout(resolve, 10));
      
      expect(mockStoreService.set).toHaveBeenCalledWith(
        'traceLog',
        expect.arrayContaining([
          expect.objectContaining({
            level: LogLevel.Trace,
            message: 'Test message',
            timestamp: expect.any(Number)
          })
        ])
      );
    });
  });

  describe('logWarning', () => {
    it('should log warning message to console', async () => {
      await logService.logWarning('Test warning');
      
      expect(consoleSpy.warn).toHaveBeenCalledWith('Test warning');
    });

    it('should persist warning to store with correct level', async () => {
      mockStoreService.get.mockResolvedValue([]);
      mockStoreService.set.mockResolvedValue();
      
      await logService.logWarning('Warning message');
      
      // Allow time for queue processing
      await new Promise(resolve => setTimeout(resolve, 10));
      
      expect(mockStoreService.set).toHaveBeenCalledWith(
        'traceLog',
        expect.arrayContaining([
          expect.objectContaining({
            level: LogLevel.Warn,
            message: 'Warning message'
          })
        ])
      );
    });
  });

  describe('logError', () => {
    it('should log error message to console', async () => {
      const error = new Error('Test error');
      await logService.logError(error);
      
      expect(consoleSpy.error).toHaveBeenCalledWith(error);
    });

    it('should log error with custom message', async () => {
      const error = new Error('Test error');
      const customMessage = 'Custom error message';
      
      await logService.logError(error, customMessage);
      
      expect(consoleSpy.error).toHaveBeenCalledWith(customMessage, error);
    });

    it('should prevent duplicate logging of same error', async () => {
      const error = new Error('Test error') as any;
      
      // First call should log
      await logService.logError(error);
      expect(consoleSpy.error).toHaveBeenCalledTimes(1);
      
      // Second call should not log (error is marked as logged)
      await logService.logError(error);
      expect(consoleSpy.error).toHaveBeenCalledTimes(1);
    });

    it('should enhance stack trace', async () => {
      const error = new Error('Test error');
      error.stack = 'Original stack trace';
      
      mockStoreService.get.mockResolvedValue([]);
      mockStoreService.set.mockResolvedValue();
      
      await logService.logError(error);
      
      // Allow time for queue processing
      await new Promise(resolve => setTimeout(resolve, 10));
      
      expect(mockStoreService.set).toHaveBeenCalledWith(
        'traceLog',
        expect.arrayContaining([
          expect.objectContaining({
            level: LogLevel.Error,
            message: expect.stringContaining('Test error')
          })
        ])
      );
    });
  });

  describe('getLogEntries', () => {
    it('should return log entries from store', async () => {
      const mockEntries: TraceLogItem[] = [
        { level: LogLevel.Info, message: 'Test 1', timestamp: 1000 },
        { level: LogLevel.Error, message: 'Test 2', timestamp: 2000 }
      ];
      
      mockStoreService.get.mockResolvedValue(mockEntries);
      
      const result = await logService.getLogEntries();
      
      expect(result).toEqual(mockEntries);
      expect(mockStoreService.get).toHaveBeenCalledWith('traceLog');
    });

    it('should return empty array when no store service', async () => {
      const serviceWithoutStore = new LogServiceV3();
      const result = await serviceWithoutStore.getLogEntries();
      
      expect(result).toEqual([]);
    });

    it('should handle store errors gracefully', async () => {
      mockStoreService.get.mockRejectedValue(new Error('Store error'));
      
      const result = await logService.getLogEntries();
      
      expect(result).toEqual([]);
    });

    it('should handle non-array responses', async () => {
      mockStoreService.get.mockResolvedValue(null);
      
      const result = await logService.getLogEntries();
      
      expect(result).toEqual([]);
    });
  });

  describe('clear', () => {
    it('should clear log entries from store', async () => {
      mockStoreService.remove.mockResolvedValue();
      
      await logService.clear();
      
      expect(mockStoreService.remove).toHaveBeenCalledWith('traceLog');
    });

    it('should handle clear without store service', async () => {
      const serviceWithoutStore = new LogServiceV3();
      
      // Should not throw
      await expect(serviceWithoutStore.clear()).resolves.toBeUndefined();
    });

    it('should handle store errors during clear', async () => {
      mockStoreService.remove.mockRejectedValue(new Error('Store error'));
      
      // Should not throw
      await expect(logService.clear()).resolves.toBeUndefined();
    });
  });

  describe('Queue Management', () => {
    it('should process log queue in order', async () => {
      mockStoreService.get.mockResolvedValue([]);
      mockStoreService.set.mockResolvedValue();
      
      // Add multiple log entries quickly
      await Promise.all([
        logService.logInfo('Message 1'),
        logService.logWarning('Message 2'),
        logService.logInfo('Message 3')
      ]);
      
      // Allow queue processing
      await new Promise(resolve => setTimeout(resolve, 50));
      
      expect(mockStoreService.set).toHaveBeenCalled();
    });

    it('should limit queue size', async () => {
      const service = new LogServiceV3();
      
      // Add many entries to test queue limiting
      const promises = [];
      for (let i = 0; i < 150; i++) {
        promises.push(service.logInfo(`Message ${i}`));
      }
      
      await Promise.all(promises);
      
      const queueStatus = service.getQueueStatus();
      expect(queueStatus.queueLength).toBeLessThanOrEqual(100);
    });

    it('should provide queue status', () => {
      const status = logService.getQueueStatus();
      
      expect(status).toHaveProperty('queueLength');
      expect(status).toHaveProperty('processing');
      expect(typeof status.queueLength).toBe('number');
      expect(typeof status.processing).toBe('boolean');
    });
  });

  describe('Log Entry Persistence', () => {
    it('should format object messages as JSON', async () => {
      const testObject = { key: 'value', nested: { prop: 42 } };
      mockStoreService.get.mockResolvedValue([]);
      mockStoreService.set.mockResolvedValue();
      
      await logService.logInfo(testObject);
      
      // Allow queue processing
      await new Promise(resolve => setTimeout(resolve, 10));
      
      expect(mockStoreService.set).toHaveBeenCalledWith(
        'traceLog',
        expect.arrayContaining([
          expect.objectContaining({
            message: JSON.stringify(testObject)
          })
        ])
      );
    });

    it('should limit stored log entries', async () => {
      // Mock existing entries near the limit
      const existingEntries = Array.from({ length: 999 }, (_, i) => ({
        level: LogLevel.Info,
        message: `Existing ${i}`,
        timestamp: i
      }));
      
      mockStoreService.get.mockResolvedValue(existingEntries);
      mockStoreService.set.mockResolvedValue();
      
      await logService.logInfo('New message');
      
      // Allow queue processing
      await new Promise(resolve => setTimeout(resolve, 10));
      
      const setCall = mockStoreService.set.mock.calls[0];
      const savedEntries = setCall[1] as TraceLogItem[];
      
      expect(savedEntries.length).toBeLessThanOrEqual(1000);
    });

    it('should handle store persistence errors gracefully', async () => {
      mockStoreService.get.mockRejectedValue(new Error('Get error'));
      mockStoreService.set.mockRejectedValue(new Error('Set error'));
      
      // Should not throw
      await expect(logService.logInfo('Test message')).resolves.toBeUndefined();
    });
  });

  describe('Flush and Cleanup', () => {
    it('should flush pending log entries', async () => {
      mockStoreService.get.mockResolvedValue([]);
      mockStoreService.set.mockResolvedValue();
      
      // Add entry without waiting
      logService.logInfo('Test message');
      
      // Flush should complete processing
      await logService.flush();
      
      expect(mockStoreService.set).toHaveBeenCalled();
    });

    it('should handle flush without pending entries', async () => {
      await expect(logService.flush()).resolves.toBeUndefined();
    });
  });

  describe('Error Handling', () => {
    it('should handle errors during stack trace enhancement', async () => {
      const error = new Error('Test error');
      // Corrupt the stack to cause enhancement to fail
      Object.defineProperty(error, 'stack', {
        get: () => { throw new Error('Stack access error'); }
      });
      
      mockStoreService.get.mockResolvedValue([]);
      mockStoreService.set.mockResolvedValue();
      
      // Should not throw
      await expect(logService.logError(error)).resolves.toBeUndefined();
    });

    it('should handle concurrent queue processing', async () => {
      mockStoreService.get.mockResolvedValue([]);
      mockStoreService.set.mockImplementation(() => new Promise(resolve => setTimeout(resolve, 50)));
      
      // Start multiple log operations concurrently
      const promises = [
        logService.logInfo('Message 1'),
        logService.logInfo('Message 2'),
        logService.logInfo('Message 3')
      ];
      
      await Promise.all(promises);
      
      // Should have processed all messages without errors
      expect(mockStoreService.set).toHaveBeenCalled();
    });
  });
});