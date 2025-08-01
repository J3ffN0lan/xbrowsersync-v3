/**
 * Manifest V3 NetworkService Implementation
 * Angular-free network service for connectivity checks and error handling
 */

import { INetworkService, ILogService } from '../interfaces/service-interfaces';
import {
  BaseError,
  HttpRequestAbortedError,
  HttpRequestFailedError,
  HttpRequestTimedOutError,
  NetworkConnectionError
} from '../errors/errors';

export class NetworkServiceV3 implements INetworkService {
  private logService: ILogService | null = null;

  constructor(logService?: ILogService) {
    this.logService = logService || null;
  }

  setLogService(logService: ILogService): void {
    this.logService = logService;
  }

  // Check if current error is a network connection error
  isNetworkConnectionError(error: any): boolean {
    return error instanceof HttpRequestTimedOutError || 
           error instanceof NetworkConnectionError ||
           error instanceof HttpRequestAbortedError ||
           (error && error.name === 'NetworkError') ||
           (error && error.message && error.message.includes('network')) ||
           (error && error.code === 'NETWORK_ERROR') ||
           // Handle fetch API errors
           (error instanceof TypeError && error.message.includes('fetch'));
  }

  // Check network connection availability
  async checkNetworkConnection(): Promise<boolean> {
    try {
      // First check navigator.onLine (basic check)
      if (!this.isNetworkConnected()) {
        throw new NetworkConnectionError();
      }

      // Perform a more robust connectivity check
      const isConnected = await this.performConnectivityCheck();
      
      if (!isConnected) {
        throw new NetworkConnectionError();
      }

      return true;
    } catch (error) {
      await this.logService?.logWarning('Network connection check failed');
      throw error instanceof NetworkConnectionError ? error : new NetworkConnectionError();
    }
  }

  // Check if network is connected (basic check using navigator.onLine)
  isNetworkConnected(): boolean {
    // Check for Cordova/mobile environment
    if (typeof window !== 'undefined' && (window as any).Connection && 
        (window.navigator as any).connection && (window.navigator as any).connection.type) {
      const connectionType = (window.navigator as any).connection.type;
      const Connection = (window as any).Connection;
      
      return connectionType !== Connection.NONE && 
             connectionType !== Connection.UNKNOWN;
    }

    // Fallback to standard navigator.onLine
    if (typeof window !== 'undefined' && window.navigator) {
      return window.navigator.onLine;
    }

    // In service worker context, assume connected if no other info available
    return true;
  }

  // Perform a more robust connectivity check by making a test request
  private async performConnectivityCheck(): Promise<boolean> {
    try {
      // Try to fetch a small resource with short timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000); // 3 second timeout

      const response = await fetch('https://www.google.com/favicon.ico', {
        method: 'HEAD',
        mode: 'no-cors',
        signal: controller.signal,
        cache: 'no-cache'
      });

      clearTimeout(timeoutId);
      return true; // If we get here, we have connectivity
    } catch (error) {
      // Network is likely unavailable
      await this.logService?.logInfo('Connectivity check failed, network may be unavailable');
      return false;
    }
  }

  // Create appropriate error from fetch response
  getErrorFromFetchResponse(response: Response): BaseError {
    let error: BaseError;

    // Check response status and create appropriate error
    switch (true) {
      case response.status === 0:
        // Status 0 usually indicates network error
        error = new NetworkConnectionError();
        break;
      case response.status >= 500:
        // Server error
        error = new HttpRequestFailedError(`Server error: ${response.status} ${response.statusText}`);
        break;
      case response.status === 408:
        // Request timeout
        error = new HttpRequestTimedOutError();
        break;
      case response.status >= 400:
        // Client error
        error = new HttpRequestFailedError(`Client error: ${response.status} ${response.statusText}`);
        break;
      default:
        // Generic HTTP error
        error = new HttpRequestFailedError(`HTTP error: ${response.status} ${response.statusText}`);
    }

    return error;
  }

  // Create appropriate error from fetch exception
  getErrorFromFetchException(error: any): BaseError {
    // Handle AbortError (request was cancelled/timed out)
    if (error.name === 'AbortError') {
      return new HttpRequestAbortedError();
    }

    // Handle TypeError (usually network errors in fetch)
    if (error instanceof TypeError) {
      if (error.message.includes('fetch')) {
        return new NetworkConnectionError();
      }
    }

    // Handle other network-related errors
    if (this.isNetworkConnectionError(error)) {
      return new NetworkConnectionError();
    }

    // Default to generic HTTP request failed error
    return new HttpRequestFailedError(error.message || 'Unknown network error');
  }

  // Make a fetch request with proper error handling
  async makeFetchRequest(url: string, options: RequestInit = {}): Promise<Response> {
    try {
      // Set default timeout if not specified
      if (!options.signal) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second default timeout
        options.signal = controller.signal;
        
        // Clear timeout when request completes
        options.signal.addEventListener('abort', () => clearTimeout(timeoutId));
      }

      const response = await fetch(url, options);
      
      // Check if response is ok
      if (!response.ok) {
        throw this.getErrorFromFetchResponse(response);
      }

      return response;
    } catch (error) {
      // Convert fetch errors to our error types
      throw this.getErrorFromFetchException(error);
    }
  }

  // Check if we're in offline mode
  isOfflineMode(): boolean {
    if (typeof window !== 'undefined' && window.navigator) {
      return !window.navigator.onLine;
    }
    return false;
  }

  // Get network connection type (if available)
  getConnectionType(): string {
    if (typeof window !== 'undefined' && (window.navigator as any).connection) {
      const connection = (window.navigator as any).connection;
      return connection.effectiveType || connection.type || 'unknown';
    }
    return 'unknown';
  }

  // Check if connection is slow (2G or slower)
  isSlowConnection(): boolean {
    const connectionType = this.getConnectionType();
    return connectionType === 'slow-2g' || connectionType === '2g';
  }

  // Get estimated download speed (if available)
  getDownlinkSpeed(): number {
    if (typeof window !== 'undefined' && (window.navigator as any).connection) {
      const connection = (window.navigator as any).connection;
      return connection.downlink || 0;
    }
    return 0;
  }

  // Add network event listeners for connection changes
  addNetworkEventListeners(
    onOnline?: () => void,
    onOffline?: () => void,
    onChange?: (event: Event) => void
  ): void {
    if (typeof window === 'undefined') {
      return;
    }

    if (onOnline) {
      window.addEventListener('online', onOnline);
    }

    if (onOffline) {
      window.addEventListener('offline', onOffline);
    }

    // Listen for connection changes (if supported)
    if (onChange && (window.navigator as any).connection) {
      (window.navigator as any).connection.addEventListener('change', onChange);
    }
  }

  // Remove network event listeners
  removeNetworkEventListeners(
    onOnline?: () => void,
    onOffline?: () => void,
    onChange?: (event: Event) => void
  ): void {
    if (typeof window === 'undefined') {
      return;
    }

    if (onOnline) {
      window.removeEventListener('online', onOnline);
    }

    if (onOffline) {
      window.removeEventListener('offline', onOffline);
    }

    // Remove connection change listener (if supported)
    if (onChange && (window.navigator as any).connection) {
      (window.navigator as any).connection.removeEventListener('change', onChange);
    }
  }

  // Test network latency by measuring round-trip time
  async measureNetworkLatency(testUrl = 'https://www.google.com/favicon.ico'): Promise<number> {
    try {
      const startTime = performance.now();
      
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      await fetch(testUrl, {
        method: 'HEAD',
        mode: 'no-cors',
        signal: controller.signal,
        cache: 'no-cache'
      });

      clearTimeout(timeoutId);
      const endTime = performance.now();
      
      return Math.round(endTime - startTime);
    } catch (error) {
      await this.logService?.logWarning('Failed to measure network latency');
      return -1; // Return -1 to indicate measurement failed
    }
  }

  // Check if a specific URL is reachable
  async isUrlReachable(url: string, timeout = 5000): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      await fetch(url, {
        method: 'HEAD',
        mode: 'no-cors',
        signal: controller.signal,
        cache: 'no-cache'
      });

      clearTimeout(timeoutId);
      return true;
    } catch (error) {
      return false;
    }
  }

  // Retry mechanism for network requests
  async retryRequest<T>(
    requestFn: () => Promise<T>,
    maxRetries = 3,
    delay = 1000
  ): Promise<T> {
    let lastError: Error;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await requestFn();
      } catch (error) {
        lastError = error as Error;
        
        // Don't retry if it's not a network error
        if (!this.isNetworkConnectionError(error)) {
          throw error;
        }

        // Don't retry on the last attempt
        if (attempt === maxRetries) {
          break;
        }

        // Wait before retrying (exponential backoff)
        const waitTime = delay * Math.pow(2, attempt - 1);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        
        await this.logService?.logInfo(`Retrying network request (attempt ${attempt + 1}/${maxRetries})`);
      }
    }

    throw lastError!;
  }
}