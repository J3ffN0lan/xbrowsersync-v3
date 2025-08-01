/**
 * Unit tests for NetworkService V3
 */

import { NetworkServiceV3 } from '../../modules/shared/services-v3/network.service';
import { LogServiceV3 } from '../../modules/shared/services-v3/log.service';
import {
  NetworkConnectionError,
  HttpRequestTimedOutError,
  HttpRequestAbortedError,
  HttpRequestFailedError
} from '../../modules/shared/errors/errors';

// Mock global objects
(global as any).window = {
  navigator: {
    onLine: true,
    connection: undefined
  },
  addEventListener: jest.fn(),
  removeEventListener: jest.fn()
};

(global as any).performance = {
  now: jest.fn(() => Date.now())
};

// Mock fetch
(global as any).fetch = jest.fn();

describe('NetworkServiceV3', () => {
  let networkService: NetworkServiceV3;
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

    // Create network service with mock log service
    networkService = new NetworkServiceV3(mockLogService);

    // Reset all mocks
    jest.clearAllMocks();
    (global.fetch as jest.Mock).mockClear();

    // Reset window navigator
    (global as any).window.navigator.onLine = true;
    (global as any).window.navigator.connection = undefined;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Constructor and Setup', () => {
    it('should create NetworkService instance', () => {
      expect(networkService).toBeInstanceOf(NetworkServiceV3);
    });

    it('should create NetworkService without log service', () => {
      const serviceWithoutLog = new NetworkServiceV3();
      expect(serviceWithoutLog).toBeInstanceOf(NetworkServiceV3);
    });

    it('should set log service after construction', () => {
      const service = new NetworkServiceV3();
      service.setLogService(mockLogService);
      // Service should now have log service set
    });
  });

  describe('isNetworkConnectionError()', () => {
    it('should identify network connection errors', () => {
      expect(networkService.isNetworkConnectionError(new NetworkConnectionError())).toBe(true);
      expect(networkService.isNetworkConnectionError(new HttpRequestTimedOutError())).toBe(true);
      expect(networkService.isNetworkConnectionError(new HttpRequestAbortedError())).toBe(true);
    });

    it('should identify errors by name', () => {
      const networkError = new Error('Network failed');
      networkError.name = 'NetworkError';
      expect(networkService.isNetworkConnectionError(networkError)).toBe(true);
    });

    it('should identify errors by message content', () => {
      const networkError = new Error('network timeout occurred');
      expect(networkService.isNetworkConnectionError(networkError)).toBe(true);
    });

    it('should identify fetch errors', () => {
      const fetchError = new TypeError('fetch failed');
      expect(networkService.isNetworkConnectionError(fetchError)).toBe(true);
    });

    it('should identify errors by code', () => {
      const networkError = new Error('Connection failed');
      (networkError as any).code = 'NETWORK_ERROR';
      expect(networkService.isNetworkConnectionError(networkError)).toBe(true);
    });

    it('should not identify non-network errors', () => {
      const genericError = new Error('Generic error');
      expect(networkService.isNetworkConnectionError(genericError)).toBe(false);
    });
  });

  describe('checkNetworkConnection()', () => {
    it('should return true for good connection', async () => {
      (global as any).window.navigator.onLine = true;
      (global.fetch as jest.Mock).mockResolvedValueOnce(new Response());

      const result = await networkService.checkNetworkConnection();

      expect(result).toBe(true);
    });

    it('should throw error when offline', async () => {
      (global as any).window.navigator.onLine = false;

      await expect(networkService.checkNetworkConnection()).rejects.toThrow(NetworkConnectionError);
    });

    it('should throw error when connectivity check fails', async () => {
      (global as any).window.navigator.onLine = true;
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Fetch failed'));

      await expect(networkService.checkNetworkConnection()).rejects.toThrow(NetworkConnectionError);
      expect(mockLogService.logWarning).toHaveBeenCalledWith('Network connection check failed');
    });
  });

  describe('isNetworkConnected()', () => {
    it('should return true when navigator.onLine is true', () => {
      (global as any).window.navigator.onLine = true;

      const result = networkService.isNetworkConnected();

      expect(result).toBe(true);
    });

    it('should return false when navigator.onLine is false', () => {
      (global as any).window.navigator.onLine = false;

      const result = networkService.isNetworkConnected();

      expect(result).toBe(false);
    });

    it('should handle Cordova connection type', () => {
      (global as any).window.Connection = { NONE: 'none', UNKNOWN: 'unknown' };
      (global as any).window.navigator.connection = { type: 'wifi' };

      const result = networkService.isNetworkConnected();

      expect(result).toBe(true);
    });

    it('should return false for Cordova NONE connection', () => {
      (global as any).window.Connection = { NONE: 'none', UNKNOWN: 'unknown' };
      (global as any).window.navigator.connection = { type: 'none' };

      const result = networkService.isNetworkConnected();

      expect(result).toBe(false);
    });

    it('should return true in service worker context', () => {
      // Simulate service worker context (no window)
      const originalWindow = (global as any).window;
      delete (global as any).window;

      const result = networkService.isNetworkConnected();

      expect(result).toBe(true);

      // Restore window
      (global as any).window = originalWindow;
    });
  });

  describe('getErrorFromFetchResponse()', () => {
    it('should create NetworkConnectionError for status 0', () => {
      const response = { status: 0, statusText: 'Network Error' } as Response;

      const error = networkService.getErrorFromFetchResponse(response);

      expect(error).toBeInstanceOf(NetworkConnectionError);
    });

    it('should create HttpRequestFailedError for server errors', () => {
      const response = { status: 500, statusText: 'Internal Server Error' } as Response;

      const error = networkService.getErrorFromFetchResponse(response);

      expect(error).toBeInstanceOf(HttpRequestFailedError);
      expect(error.message).toContain('Server error: 500');
    });

    it('should create HttpRequestTimedOutError for timeout', () => {
      const response = { status: 408, statusText: 'Request Timeout' } as Response;

      const error = networkService.getErrorFromFetchResponse(response);

      expect(error).toBeInstanceOf(HttpRequestTimedOutError);
    });

    it('should create HttpRequestFailedError for client errors', () => {
      const response = { status: 404, statusText: 'Not Found' } as Response;

      const error = networkService.getErrorFromFetchResponse(response);

      expect(error).toBeInstanceOf(HttpRequestFailedError);
      expect(error.message).toContain('Client error: 404');
    });

    it('should create generic HttpRequestFailedError for other status codes', () => {
      const response = { status: 200, statusText: 'OK' } as Response;

      const error = networkService.getErrorFromFetchResponse(response);

      expect(error).toBeInstanceOf(HttpRequestFailedError);
      expect(error.message).toContain('HTTP error: 200');
    });
  });

  describe('getErrorFromFetchException()', () => {
    it('should create HttpRequestAbortedError for AbortError', () => {
      const abortError = new Error('Request aborted');
      abortError.name = 'AbortError';

      const error = networkService.getErrorFromFetchException(abortError);

      expect(error).toBeInstanceOf(HttpRequestAbortedError);
    });

    it('should create NetworkConnectionError for fetch TypeError', () => {
      const fetchError = new TypeError('fetch failed');

      const error = networkService.getErrorFromFetchException(fetchError);

      expect(error).toBeInstanceOf(NetworkConnectionError);
    });

    it('should create NetworkConnectionError for network errors', () => {
      const networkError = new NetworkConnectionError();

      const error = networkService.getErrorFromFetchException(networkError);

      expect(error).toBeInstanceOf(NetworkConnectionError);
    });

    it('should create generic HttpRequestFailedError for other errors', () => {
      const genericError = new Error('Generic error');

      const error = networkService.getErrorFromFetchException(genericError);

      expect(error).toBeInstanceOf(HttpRequestFailedError);
      expect(error.message).toBe('Generic error');
    });

    it('should handle errors without message', () => {
      const errorWithoutMessage = new Error();
      errorWithoutMessage.message = '';

      const error = networkService.getErrorFromFetchException(errorWithoutMessage);

      expect(error).toBeInstanceOf(HttpRequestFailedError);
      expect(error.message).toBe('Unknown network error');
    });
  });

  describe('makeFetchRequest()', () => {
    it('should make successful fetch request', async () => {
      const mockResponse = new Response('test', { status: 200 });
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse);

      const response = await networkService.makeFetchRequest('https://example.com');

      expect(response).toBe(mockResponse);
      expect(global.fetch).toHaveBeenCalledWith('https://example.com', expect.any(Object));
    });

    it('should throw error for non-ok response', async () => {
      const mockResponse = new Response('error', { status: 404 });
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse);

      await expect(networkService.makeFetchRequest('https://example.com')).rejects.toThrow(HttpRequestFailedError);
    });

    it('should handle fetch exceptions', async () => {
      const fetchError = new TypeError('fetch failed');
      (global.fetch as jest.Mock).mockRejectedValueOnce(fetchError);

      await expect(networkService.makeFetchRequest('https://example.com')).rejects.toThrow(NetworkConnectionError);
    });

    it('should set default timeout', async () => {
      const mockResponse = new Response('test', { status: 200 });
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse);

      await networkService.makeFetchRequest('https://example.com');

      expect(global.fetch).toHaveBeenCalledWith('https://example.com', expect.objectContaining({
        signal: expect.any(AbortSignal)
      }));
    });

    it('should use provided options', async () => {
      const mockResponse = new Response('test', { status: 200 });
      (global.fetch as jest.Mock).mockResolvedValueOnce(mockResponse);
      const options = { method: 'POST', headers: { 'Content-Type': 'application/json' } };

      await networkService.makeFetchRequest('https://example.com', options);

      expect(global.fetch).toHaveBeenCalledWith('https://example.com', expect.objectContaining(options));
    });
  });

  describe('isOfflineMode()', () => {
    it('should return false when online', () => {
      (global as any).window.navigator.onLine = true;

      const result = networkService.isOfflineMode();

      expect(result).toBe(false);
    });

    it('should return true when offline', () => {
      (global as any).window.navigator.onLine = false;

      const result = networkService.isOfflineMode();

      expect(result).toBe(true);
    });

    it('should return false when window is undefined', () => {
      const originalWindow = (global as any).window;
      delete (global as any).window;

      const result = networkService.isOfflineMode();

      expect(result).toBe(false);

      // Restore window
      (global as any).window = originalWindow;
    });
  });

  describe('getConnectionType()', () => {
    it('should return connection type when available', () => {
      (global as any).window.navigator.connection = { effectiveType: '4g' };

      const result = networkService.getConnectionType();

      expect(result).toBe('4g');
    });

    it('should return type when effectiveType not available', () => {
      (global as any).window.navigator.connection = { type: 'cellular' };

      const result = networkService.getConnectionType();

      expect(result).toBe('cellular');
    });

    it('should return unknown when connection not available', () => {
      (global as any).window.navigator.connection = undefined;

      const result = networkService.getConnectionType();

      expect(result).toBe('unknown');
    });

    it('should return unknown when window is undefined', () => {
      const originalWindow = (global as any).window;
      delete (global as any).window;

      const result = networkService.getConnectionType();

      expect(result).toBe('unknown');

      // Restore window
      (global as any).window = originalWindow;
    });
  });

  describe('isSlowConnection()', () => {
    it('should return true for slow-2g connection', () => {
      (global as any).window.navigator.connection = { effectiveType: 'slow-2g' };

      const result = networkService.isSlowConnection();

      expect(result).toBe(true);
    });

    it('should return true for 2g connection', () => {
      (global as any).window.navigator.connection = { effectiveType: '2g' };

      const result = networkService.isSlowConnection();

      expect(result).toBe(true);
    });

    it('should return false for fast connections', () => {
      (global as any).window.navigator.connection = { effectiveType: '4g' };

      const result = networkService.isSlowConnection();

      expect(result).toBe(false);
    });
  });

  describe('getDownlinkSpeed()', () => {
    it('should return downlink speed when available', () => {
      (global as any).window.navigator.connection = { downlink: 10.5 };

      const result = networkService.getDownlinkSpeed();

      expect(result).toBe(10.5);
    });

    it('should return 0 when downlink not available', () => {
      (global as any).window.navigator.connection = {};

      const result = networkService.getDownlinkSpeed();

      expect(result).toBe(0);
    });

    it('should return 0 when connection not available', () => {
      (global as any).window.navigator.connection = undefined;

      const result = networkService.getDownlinkSpeed();

      expect(result).toBe(0);
    });
  });

  describe('addNetworkEventListeners()', () => {
    it('should add online and offline listeners', () => {
      const onOnline = jest.fn();
      const onOffline = jest.fn();

      networkService.addNetworkEventListeners(onOnline, onOffline);

      expect(window.addEventListener).toHaveBeenCalledWith('online', onOnline);
      expect(window.addEventListener).toHaveBeenCalledWith('offline', onOffline);
    });

    it('should add connection change listener when available', () => {
      const onChange = jest.fn();
      const mockConnection = { addEventListener: jest.fn() };
      (global as any).window.navigator.connection = mockConnection;

      networkService.addNetworkEventListeners(undefined, undefined, onChange);

      expect(mockConnection.addEventListener).toHaveBeenCalledWith('change', onChange);
    });

    it('should handle missing window gracefully', () => {
      const originalWindow = (global as any).window;
      delete (global as any).window;

      expect(() => networkService.addNetworkEventListeners(jest.fn(), jest.fn())).not.toThrow();

      // Restore window
      (global as any).window = originalWindow;
    });
  });

  describe('removeNetworkEventListeners()', () => {
    it('should remove online and offline listeners', () => {
      const onOnline = jest.fn();
      const onOffline = jest.fn();

      networkService.removeNetworkEventListeners(onOnline, onOffline);

      expect(window.removeEventListener).toHaveBeenCalledWith('online', onOnline);
      expect(window.removeEventListener).toHaveBeenCalledWith('offline', onOffline);
    });

    it('should remove connection change listener when available', () => {
      const onChange = jest.fn();
      const mockConnection = { removeEventListener: jest.fn() };
      (global as any).window.navigator.connection = mockConnection;

      networkService.removeNetworkEventListeners(undefined, undefined, onChange);

      expect(mockConnection.removeEventListener).toHaveBeenCalledWith('change', onChange);
    });
  });

  describe('measureNetworkLatency()', () => {
    it('should measure network latency successfully', async () => {
      const startTime = 100;
      const endTime = 250;
      (global as any).performance.now = jest.fn()
        .mockReturnValueOnce(startTime)
        .mockReturnValueOnce(endTime);
      
      (global.fetch as jest.Mock).mockResolvedValueOnce(new Response());

      const latency = await networkService.measureNetworkLatency();

      expect(latency).toBe(150); // endTime - startTime
    });

    it('should return -1 when measurement fails', async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Fetch failed'));

      const latency = await networkService.measureNetworkLatency();

      expect(latency).toBe(-1);
      expect(mockLogService.logWarning).toHaveBeenCalledWith('Failed to measure network latency');
    });
  });

  describe('isUrlReachable()', () => {
    it('should return true for reachable URL', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(new Response());

      const result = await networkService.isUrlReachable('https://example.com');

      expect(result).toBe(true);
    });

    it('should return false for unreachable URL', async () => {
      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('Not reachable'));

      const result = await networkService.isUrlReachable('https://example.com');

      expect(result).toBe(false);
    });

    it('should use custom timeout', async () => {
      (global.fetch as jest.Mock).mockResolvedValueOnce(new Response());

      await networkService.isUrlReachable('https://example.com', 10000);

      expect(global.fetch).toHaveBeenCalledWith('https://example.com', expect.objectContaining({
        signal: expect.any(AbortSignal)
      }));
    });
  });

  describe('retryRequest()', () => {
    it('should succeed on first attempt', async () => {
      const requestFn = jest.fn().mockResolvedValue('success');

      const result = await networkService.retryRequest(requestFn);

      expect(result).toBe('success');
      expect(requestFn).toHaveBeenCalledTimes(1);
    });

    it('should retry on network errors', async () => {
      const networkError = new NetworkConnectionError();
      const requestFn = jest.fn()
        .mockRejectedValueOnce(networkError)
        .mockRejectedValueOnce(networkError)
        .mockResolvedValueOnce('success');

      const result = await networkService.retryRequest(requestFn, 3, 100);

      expect(result).toBe('success');
      expect(requestFn).toHaveBeenCalledTimes(3);
    });

    it('should not retry on non-network errors', async () => {
      const genericError = new Error('Generic error');
      const requestFn = jest.fn().mockRejectedValue(genericError);

      await expect(networkService.retryRequest(requestFn)).rejects.toThrow('Generic error');
      expect(requestFn).toHaveBeenCalledTimes(1);
    });

    it('should throw error after max retries', async () => {
      const networkError = new NetworkConnectionError();
      const requestFn = jest.fn().mockRejectedValue(networkError);

      await expect(networkService.retryRequest(requestFn, 2)).rejects.toThrow(NetworkConnectionError);
      expect(requestFn).toHaveBeenCalledTimes(2);
    });

    it('should log retry attempts', async () => {
      const networkError = new NetworkConnectionError();
      const requestFn = jest.fn()
        .mockRejectedValueOnce(networkError)
        .mockResolvedValueOnce('success');

      await networkService.retryRequest(requestFn, 3, 100);

      expect(mockLogService.logInfo).toHaveBeenCalledWith('Retrying network request (attempt 2/3)');
    });
  });

  describe('Error Handling', () => {
    it('should handle undefined errors gracefully', () => {
      expect(networkService.isNetworkConnectionError(undefined)).toBe(false);
      expect(networkService.isNetworkConnectionError(null)).toBe(false);
    });

    it('should create appropriate errors for different response types', () => {
      const responses = [
        { status: 0, expected: NetworkConnectionError },
        { status: 400, expected: HttpRequestFailedError },
        { status: 408, expected: HttpRequestTimedOutError },
        { status: 500, expected: HttpRequestFailedError }
      ];

      responses.forEach(({ status, expected }) => {
        const response = { status, statusText: `Status ${status}` } as Response;
        const error = networkService.getErrorFromFetchResponse(response);
        expect(error).toBeInstanceOf(expected);
      });
    });
  });
});