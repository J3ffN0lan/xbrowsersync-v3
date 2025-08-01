/**
 * Manifest V3 StoreService Implementation
 * Angular-free storage service using browser.storage API
 */

import browser from 'webextension-polyfill';
import { IStoreService, ILogService } from '../interfaces/service-interfaces';
import { StoreKey } from '../store/store.enum';
import { StoreContent, TraceLogItem } from '../store/store.interface';

export class StoreServiceV3 implements IStoreService {
  private logService: ILogService | null = null;
  private initialized = false;

  constructor(logService?: ILogService) {
    this.logService = logService || null;
  }

  // Set log service after construction (for dependency injection)
  setLogService(logService: ILogService): void {
    this.logService = logService;
  }

  async init(): Promise<void> {
    if (this.initialized) {
      return;
    }

    try {
      // Clear existing storage and set defaults
      await this.clear();
      
      // Set default values for all store keys
      await Promise.all([
        this.setInStorage(StoreKey.AlternateSearchBarPosition, false),
        this.setInStorage(StoreKey.AutoFetchMetadata, true),
        this.setInStorage(StoreKey.CheckForAppUpdates, true),
        this.setInStorage(StoreKey.DarkModeEnabled, false),
        this.setInStorage(StoreKey.DefaultToFolderView, false),
        this.setInStorage(StoreKey.DisplayHelp, true),
        this.setInStorage(StoreKey.DisplayOtherSyncsWarning, false),
        this.setInStorage(StoreKey.DisplayPermissions, false),
        this.setInStorage(StoreKey.DisplayTelemetryCheck, true),
        this.setInStorage(StoreKey.DisplayUpdated, false),
        this.setInStorage(StoreKey.SyncBookmarksToolbar, false),
        this.setInStorage(StoreKey.SyncEnabled, false),
        this.setInStorage(StoreKey.TelemetryEnabled, true)
      ]);

      this.initialized = true;
      await this.logService?.logInfo('Store service initialized with default values');
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to initialize store service');
      throw error;
    }
  }

  async get<T = StoreContent>(keys?: string | string[]): Promise<T> {
    try {
      // If no keys provided, get all keys
      const keysToGet = keys === undefined ? await this.keys() : keys;
      const keysArray = Array.isArray(keysToGet) ? keysToGet : [keysToGet];

      if (keysArray.length === 0) {
        return {} as T;
      }

      // Handle trace log separately as it has special storage logic
      const regularKeys = keysArray.filter(key => key !== StoreKey.TraceLog);
      const needsTraceLog = keysArray.includes(StoreKey.TraceLog);

      let results: any = {};

      // Get regular keys from chrome.storage.local
      if (regularKeys.length > 0) {
        const regularResults = await browser.storage.local.get(regularKeys);
        results = { ...results, ...regularResults };
      }

      // Get trace log separately (stored as array)
      if (needsTraceLog) {
        const traceLogResult = await browser.storage.local.get(StoreKey.TraceLog);
        results[StoreKey.TraceLog] = traceLogResult[StoreKey.TraceLog] || [];
      }

      // If result object only has one key, return just the value
      if (Object.keys(results).length === 1 && keysArray.length === 1) {
        return results[keysArray[0]];
      }

      return results as T;
    } catch (error) {
      await this.logService?.logError(error as Error, `Failed to get from store: ${JSON.stringify(keys)}`);
      throw error;
    }
  }

  async set(key: string, value?: any): Promise<void> {
    if (!key) {
      return;
    }

    try {
      if (value === undefined) {
        // If value is undefined, remove the key
        await this.remove(key);
      } else {
        await this.setInStorage(key, value);
      }
    } catch (error) {
      await this.logService?.logError(error as Error, `Failed to set store value for key: ${key}`);
      throw error;
    }
  }

  async remove(keys: string | string[]): Promise<void> {
    try {
      const keysArray = Array.isArray(keys) ? keys : [keys];
      await browser.storage.local.remove(keysArray);
    } catch (error) {
      await this.logService?.logError(error as Error, `Failed to remove from store: ${JSON.stringify(keys)}`);
      throw error;
    }
  }

  async keys(): Promise<string[]> {
    try {
      const allData = await browser.storage.local.get(null);
      return Object.keys(allData);
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to get store keys');
      return [];
    }
  }

  async clear(): Promise<void> {
    try {
      await browser.storage.local.clear();
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to clear store');
      throw error;
    }
  }

  // Private helper method for setting values with special trace log handling
  private async setInStorage(key: string, value: any): Promise<void> {
    if (key === StoreKey.TraceLog) {
      // Handle trace log as array append operation
      await this.addToTraceLog(value as TraceLogItem);
    } else {
      // Regular storage operation
      await browser.storage.local.set({ [key]: value });
    }
  }

  // Special handling for trace log to append items instead of replacing
  private async addToTraceLog(newLogItem: TraceLogItem): Promise<void> {
    try {
      const existing = await browser.storage.local.get(StoreKey.TraceLog);
      const traceLogItems: TraceLogItem[] = existing[StoreKey.TraceLog] || [];
      
      traceLogItems.push(newLogItem);
      
      // Limit trace log size to prevent storage bloat
      const maxLogEntries = 1000;
      if (traceLogItems.length > maxLogEntries) {
        traceLogItems.splice(0, traceLogItems.length - maxLogEntries);
      }
      
      await browser.storage.local.set({ [StoreKey.TraceLog]: traceLogItems });
    } catch (error) {
      // If we can't append to trace log, just replace it
      await browser.storage.local.set({ [StoreKey.TraceLog]: [newLogItem] });
    }
  }

  // Utility method to get storage usage (useful for monitoring)
  async getStorageUsage(): Promise<{ bytesInUse: number; quotaBytes: number }> {
    try {
      if (browser.storage.local.getBytesInUse) {
        const bytesInUse = await browser.storage.local.getBytesInUse();
        return {
          bytesInUse,
          quotaBytes: browser.storage.local.QUOTA_BYTES || 10485760 // 10MB default
        };
      }
      return { bytesInUse: 0, quotaBytes: 0 };
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to get storage usage');
      return { bytesInUse: 0, quotaBytes: 0 };
    }
  }

  // Method to export all data (useful for backup/migration)
  async exportAllData(): Promise<Record<string, any>> {
    try {
      return await browser.storage.local.get(null);
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to export store data');
      return {};
    }
  }

  // Method to import data (useful for restore/migration)
  async importData(data: Record<string, any>): Promise<void> {
    try {
      await browser.storage.local.set(data);
      await this.logService?.logInfo(`Imported ${Object.keys(data).length} store items`);
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to import store data');
      throw error;
    }
  }

  // Check if store is initialized
  isInitialized(): boolean {
    return this.initialized;
  }

  // Method to validate store integrity
  async validateStore(): Promise<boolean> {
    try {
      // Check that we can read and write to storage
      const testKey = '__store_validation_test__';
      const testValue = Date.now().toString();
      
      await browser.storage.local.set({ [testKey]: testValue });
      const result = await browser.storage.local.get(testKey);
      await browser.storage.local.remove(testKey);

      const isValid = result[testKey] === testValue;
      
      if (isValid) {
        await this.logService?.logInfo('Store validation passed');
      } else {
        await this.logService?.logWarning('Store validation failed');
      }

      return isValid;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Store validation error');
      return false;
    }
  }
}