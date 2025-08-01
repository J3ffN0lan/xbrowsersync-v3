/**
 * Manifest V3 LogService Implementation
 * Angular-free logging service for service worker environment
 */

import { ILogService, IStoreService, ServiceError } from '../interfaces/service-interfaces';
import { LogLevel } from '../log/log.enum';
import { TraceLogItem } from '../store/store.interface';
import { StoreKey } from '../store/store.enum';

interface LogQueueItem {
  level: LogLevel;
  message: string | object;
  error?: Error;
  timestamp: number;
}

export class LogServiceV3 implements ILogService {
  private storeService: IStoreService | null = null;
  private logQueue: LogQueueItem[] = [];
  private processingQueue = false;
  private maxQueueSize = 100;
  private maxLogEntries = 1000;

  constructor(storeService?: IStoreService) {
    this.storeService = storeService || null;
  }

  // Set store service after construction (for dependency injection)
  setStoreService(storeService: IStoreService): void {
    this.storeService = storeService;
  }

  async logInfo(message: string | object): Promise<void> {
    if (!message) {
      return;
    }

    // Output to console immediately
    console.info(message);

    // Add to queue for persistence
    this.addToQueue({
      level: LogLevel.Trace,
      message,
      timestamp: Date.now()
    });

    await this.processQueue();
  }

  async logWarning(message: string | object): Promise<void> {
    if (!message) {
      return;
    }

    // Output to console immediately
    console.warn(message);

    // Add to queue for persistence
    this.addToQueue({
      level: LogLevel.Warn,
      message,
      timestamp: Date.now()
    });

    await this.processQueue();
  }

  async logError(error: Error, message?: string): Promise<void> {
    // Prevent duplicate logging
    const serviceError = error as ServiceError;
    if (serviceError.logged) {
      return;
    }

    // Mark as logged
    serviceError.logged = true;

    // Output to console immediately
    if (message) {
      console.error(message, error);
    } else {
      console.error(error);
    }

    // Enhance stack trace if available
    await this.enhanceStackTrace(error);

    // Add to queue for persistence
    this.addToQueue({
      level: LogLevel.Error,
      message: message || error.message,
      error,
      timestamp: Date.now()
    });

    await this.processQueue();
  }

  async getLogEntries(): Promise<TraceLogItem[]> {
    if (!this.storeService) {
      return [];
    }

    try {
      const entries = await this.storeService.get<TraceLogItem[]>(StoreKey.TraceLog);
      return Array.isArray(entries) ? entries : [];
    } catch (error) {
      console.error('Failed to retrieve log entries:', error);
      return [];
    }
  }

  async clear(): Promise<void> {
    if (!this.storeService) {
      return;
    }

    try {
      await this.storeService.remove(StoreKey.TraceLog);
    } catch (error) {
      console.error('Failed to clear log entries:', error);
    }
  }

  private addToQueue(item: LogQueueItem): void {
    // Prevent queue from growing too large
    if (this.logQueue.length >= this.maxQueueSize) {
      this.logQueue.shift(); // Remove oldest item
    }

    this.logQueue.push(item);
  }

  private async processQueue(): Promise<void> {
    // Don't process if already processing or no store service
    if (this.processingQueue || !this.storeService || this.logQueue.length === 0) {
      return;
    }

    this.processingQueue = true;

    try {
      // Process all queued items
      while (this.logQueue.length > 0) {
        const item = this.logQueue.shift();
        if (item) {
          await this.persistLogItem(item);
        }
      }
    } catch (error) {
      console.error('Failed to process log queue:', error);
    } finally {
      this.processingQueue = false;
    }
  }

  private async persistLogItem(item: LogQueueItem): Promise<void> {
    if (!this.storeService) {
      return;
    }

    try {
      // Format the log message
      let message = typeof item.message === 'object' 
        ? JSON.stringify(item.message) 
        : item.message.toString();

      // Add error details if present
      if (item.error) {
        const errorDetails = item.error.stack || item.error.message || item.error.toString();
        message += ` ${errorDetails.replace(/\s+/g, ' ')}`;
      }

      // Create log entry
      const logEntry: TraceLogItem = {
        level: item.level,
        message,
        timestamp: item.timestamp
      };

      // Get existing log entries
      let existingEntries: TraceLogItem[] = [];
      try {
        const stored = await this.storeService.get<TraceLogItem[]>(StoreKey.TraceLog);
        existingEntries = Array.isArray(stored) ? stored : [];
      } catch (error) {
        // If we can't read existing entries, start fresh
        existingEntries = [];
      }

      // Add new entry
      existingEntries.push(logEntry);

      // Trim to max entries to prevent storage bloat
      if (existingEntries.length > this.maxLogEntries) {
        existingEntries = existingEntries.slice(-this.maxLogEntries);
      }

      // Save back to storage
      await this.storeService.set(StoreKey.TraceLog, existingEntries);

    } catch (error) {
      console.error('Failed to persist log item:', error);
    }
  }

  private async enhanceStackTrace(error: Error): Promise<void> {
    // In a service worker environment, we don't have access to stacktrace-js
    // So we'll work with the native stack trace
    if (!error.stack) {
      return;
    }

    try {
      // Clean up the stack trace for better readability
      const stackLines = error.stack.split('\n');
      const cleanedStack = stackLines
        .filter(line => line.trim().length > 0)
        .map(line => line.trim())
        .join('\n');

      error.stack = `${error.name} (${error.constructor.name}): ${error.message}\n${cleanedStack}`;
    } catch (enhanceError) {
      // If we can't enhance the stack trace, just leave it as is
      console.warn('Failed to enhance stack trace:', enhanceError);
    }
  }

  // Utility method for setting log level filtering (if needed in the future)
  private shouldLog(level: LogLevel): boolean {
    // For now, log everything. In the future, this could be configurable
    return true;
  }

  // Method to flush queue immediately (useful for testing or shutdown)
  async flush(): Promise<void> {
    await this.processQueue();
  }

  // Method to get queue status (useful for debugging)
  getQueueStatus(): { queueLength: number; processing: boolean } {
    return {
      queueLength: this.logQueue.length,
      processing: this.processingQueue
    };
  }
}