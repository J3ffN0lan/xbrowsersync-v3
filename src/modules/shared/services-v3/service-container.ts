/**
 * Manifest V3 Service Container
 * Dependency injection container for service worker environment
 */

import { IServiceContainer, ServiceInitOptions, ServiceError } from '../interfaces/service-interfaces';
import { LogServiceV3 } from './log.service';
import { StoreServiceV3 } from './store.service';
import { SettingsServiceV3 } from './settings.service';
import { PlatformServiceV3 } from './platform.service';
import { UtilityServiceV3 } from './utility.service';

export class ServiceContainerV3 implements IServiceContainer {
  private static instance: ServiceContainerV3;
  private services: Map<string, any> = new Map();
  private initialized = false;
  private initializing = false;

  private constructor() {
    // Private constructor for singleton pattern
  }

  static getInstance(): ServiceContainerV3 {
    if (!ServiceContainerV3.instance) {
      ServiceContainerV3.instance = new ServiceContainerV3();
    }
    return ServiceContainerV3.instance;
  }

  getService<T>(name: string): T {
    const service = this.services.get(name);
    if (!service) {
      throw new Error(`Service '${name}' not found. Make sure it's registered and initialized.`);
    }
    return service;
  }

  setService(name: string, service: any): void {
    this.services.set(name, service);
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  async initializeServices(options: ServiceInitOptions = {}): Promise<void> {
    // Prevent concurrent initialization
    if (this.initializing) {
      throw new Error('Services are already being initialized');
    }

    if (this.initialized) {
      return;
    }

    this.initializing = true;

    try {
      console.log('🚀 Initializing xBrowserSync V3 services...');

      // Phase 1: Initialize services with no dependencies
      const logService = new LogServiceV3();
      this.setService('log', logService);
      
      const storeService = new StoreServiceV3(logService);
      this.setService('store', storeService);

      // Initialize store service (sets up defaults)
      await storeService.init();
      
      // Phase 2: Initialize services with basic dependencies
      const platformService = new PlatformServiceV3(logService);
      this.setService('platform', platformService);

      const utilityService = new UtilityServiceV3(storeService, logService);
      this.setService('utility', utilityService);

      const settingsService = new SettingsServiceV3(storeService, logService);
      this.setService('settings', settingsService);

      // Phase 3: Wire up cross-dependencies
      // LogService needs StoreService for persistence
      logService.setStoreService(storeService);
      
      // PlatformService needs additional services (would be set when available)
      platformService.setLogService(logService);

      // Phase 4: Initialize placeholder services for future implementation
      await this.initializePlaceholderServices(logService, storeService);

      this.initialized = true;
      await logService.logInfo('✅ All V3 services initialized successfully');
      
      console.log('✅ xBrowserSync V3 service container ready');
    } catch (error) {
      this.initialized = false;
      console.error('❌ Failed to initialize services:', error);
      throw new ServiceError(`Service initialization failed: ${error}`);
    } finally {
      this.initializing = false;
    }
  }

  private async initializePlaceholderServices(logService: LogServiceV3, storeService: StoreServiceV3): Promise<void> {
    // These services will be implemented in Phase 2 of the migration
    // For now, we create minimal implementations to support the service worker

    // Network Service
    const networkService = {
      isNetworkConnectionError: (error: any) => {
        return error?.message?.includes('network') || 
               error?.message?.includes('fetch') ||
               error?.code === 'NETWORK_ERROR';
      },
      checkNetworkConnection: async () => {
        try {
          const response = await fetch('https://www.google.com/generate_204', { 
            method: 'HEAD',
            mode: 'no-cors'
          });
          return true;
        } catch {
          return false;
        }
      }
    };
    this.setService('network', networkService);

    // Sync Service (placeholder)
    const syncService = {
      enableSync: async () => {
        await logService.logInfo('Sync enable requested (placeholder)');
      },
      disableSync: async () => {
        await logService.logInfo('Sync disable requested (placeholder)');
      },
      executeSync: async () => {
        await logService.logInfo('Sync execution requested (placeholder)');
      },
      queueSync: async (sync: any, runSync?: boolean) => {
        await logService.logInfo(`Sync queued: ${JSON.stringify(sync)} (placeholder)`);
      },
      getCurrentSync: () => null,
      getSyncQueueLength: () => 0
    };
    this.setService('sync', syncService);

    // Telemetry Service (placeholder)
    const telemetryService = {
      submitTelemetry: async () => {
        const telemetryEnabled = await storeService.get('telemetryEnabled');
        if (telemetryEnabled) {
          await logService.logInfo('Telemetry submission requested (placeholder)');
        }
      }
    };
    this.setService('telemetry', telemetryService);

    // Upgrade Service (placeholder)
    const upgradeService = {
      checkIfUpgradeRequired: async (version: string) => {
        // For now, assume no upgrade is required
        return false;
      },
      setLastUpgradeVersion: async (version: string) => {
        await storeService.set('lastUpgradeVersion', version);
      },
      upgrade: async (version: string) => {
        await logService.logInfo(`Upgrade to ${version} requested (placeholder)`);
      }
    };
    this.setService('upgrade', upgradeService);

    // Backup Restore Service (placeholder)
    const backupRestoreService = {
      runAutoBackUp: async () => {
        await logService.logInfo('Auto backup requested (placeholder)');
      }
    };
    this.setService('backupRestore', backupRestoreService);

    // Bookmark Services (placeholders)
    const bookmarkHelperService = {
      // Placeholder methods
    };
    this.setService('bookmarkHelper', bookmarkHelperService);

    const bookmarkIdMapperService = {
      // Placeholder methods
    };
    this.setService('bookmarkIdMapper', bookmarkIdMapperService);

    const bookmarkService = {
      getNativeBookmarksAsBookmarks: async () => {
        // Return Chrome bookmarks
        const bookmarkTree = await chrome.bookmarks.getTree();
        return bookmarkTree;
      },
      enableEventListeners: async () => {
        await logService.logInfo('Bookmark event listeners enabled (placeholder)');
      },
      disableEventListeners: async () => {
        await logService.logInfo('Bookmark event listeners disabled (placeholder)');
      }
    };
    this.setService('bookmark', bookmarkService);

    // Alert Service (placeholder)
    const alertService = {
      // Placeholder methods
    };
    this.setService('alert', alertService);
  }

  // Get all registered service names
  getServiceNames(): string[] {
    return Array.from(this.services.keys());
  }

  // Check if a service is registered
  hasService(name: string): boolean {
    return this.services.has(name);
  }

  // Get service initialization status
  getInitializationStatus(): {
    initialized: boolean;
    initializing: boolean;
    serviceCount: number;
    services: string[];
  } {
    return {
      initialized: this.initialized,
      initializing: this.initializing,
      serviceCount: this.services.size,
      services: this.getServiceNames()
    };
  }

  // Clean shutdown of services
  async shutdown(): Promise<void> {
    try {
      const logService = this.services.get('log') as LogServiceV3;
      await logService?.logInfo('🔄 Shutting down service container...');

      // Flush any pending operations
      if (logService && typeof logService.flush === 'function') {
        await logService.flush();
      }

      // Clear all services
      this.services.clear();
      this.initialized = false;
      this.initializing = false;

      console.log('🔄 Service container shutdown complete');
    } catch (error) {
      console.error('❌ Error during service container shutdown:', error);
    }
  }

  // Restart services (useful for testing or error recovery)
  async restart(options: ServiceInitOptions = {}): Promise<void> {
    await this.shutdown();
    await this.initializeServices(options);
  }

  // Health check for all services
  async healthCheck(): Promise<{
    healthy: boolean;
    services: Record<string, boolean>;
    errors: string[];
  }> {
    const result = {
      healthy: true,
      services: {} as Record<string, boolean>,
      errors: [] as string[]
    };

    try {
      // Check store service
      const storeService = this.getService<StoreServiceV3>('store');
      if (storeService) {
        result.services.store = await storeService.validateStore();
        if (!result.services.store) {
          result.errors.push('Store service validation failed');
        }
      }

      // Check log service
      const logService = this.getService<LogServiceV3>('log');
      if (logService) {
        const queueStatus = logService.getQueueStatus();
        result.services.log = queueStatus.queueLength < 100; // Healthy if queue not too large
        if (!result.services.log) {
          result.errors.push(`Log service queue too large: ${queueStatus.queueLength}`);
        }
      }

      // Add more service health checks as needed...

      result.healthy = result.errors.length === 0;
    } catch (error) {
      result.healthy = false;
      result.errors.push(`Health check failed: ${error}`);
    }

    return result;
  }

  // Debug information
  getDebugInfo(): Record<string, any> {
    return {
      initialized: this.initialized,
      initializing: this.initializing,
      serviceCount: this.services.size,
      services: this.getServiceNames(),
      memoryUsage: this.getMemoryUsage()
    };
  }

  private getMemoryUsage(): any {
    // In service worker context, memory info might be limited
    try {
      return {
        // @ts-ignore - performance.memory might not be available in all contexts
        used: performance.memory?.usedJSHeapSize || 0,
        // @ts-ignore
        total: performance.memory?.totalJSHeapSize || 0,
        // @ts-ignore
        limit: performance.memory?.jsHeapSizeLimit || 0
      };
    } catch {
      return { used: 0, total: 0, limit: 0 };
    }
  }
}

// Custom error class for service-related errors
class ServiceError extends Error {
  logged?: boolean;
  code?: string;
  details?: any;

  constructor(message: string, code?: string, details?: any) {
    super(message);
    this.name = 'ServiceError';
    this.code = code;
    this.details = details;
  }
}

export { ServiceError };