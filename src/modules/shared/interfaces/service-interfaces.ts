/**
 * Service interfaces for Manifest V3 migration
 * These interfaces define the contracts that services must implement
 * to work in both Angular DI and standalone service worker contexts
 */

import { LogLevel } from '../log/log.enum';
import { StoreKey } from '../store/store.enum';
import { TraceLogItem, StoreContent } from '../store/store.interface';
import { AllSettings } from '../settings/settings.interface';
import { PlatformInfo, WebpageMetadata } from '../global-shared.interface';
import { SyncType } from '../sync/sync.enum';
import { Sync } from '../sync/sync.interface';
import { AutoBackUpSchedule } from '../backup-restore/backup-restore.interface';

// Core logging interface
export interface ILogService {
  logInfo(message: string | object): Promise<void>;
  logWarning(message: string | object): Promise<void>;
  logError(error: Error, message?: string): Promise<void>;
  getLogEntries(): Promise<TraceLogItem[]>;
  clear(): Promise<void>;
}

// Storage abstraction interface
export interface IStoreService {
  init(): Promise<void>;
  get<T = StoreContent>(keys?: string | string[]): Promise<T>;
  set(key: string, value?: any): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
  keys(): Promise<string[]>;
  clear(): Promise<void>;
}

// Settings management interface
export interface ISettingsService {
  all(): Promise<AllSettings>;
  alternateSearchBarPosition(newValue?: boolean): Promise<boolean>;
  autoFetchMetadata(newValue?: boolean): Promise<boolean>;
  checkForAppUpdates(newValue?: boolean): Promise<boolean>;
  darkModeEnabled(newValue?: boolean): Promise<boolean>;
  defaultToFolderView(newValue?: boolean): Promise<boolean>;
  syncBookmarksToolbar(newValue?: boolean): Promise<boolean>;
  telemetryEnabled(newValue?: boolean): Promise<boolean>;
}

// Platform abstraction interface
export interface IPlatformService {
  platformName: string;
  
  // Browser information
  getAppVersion(): Promise<string>;
  getAppVersionName(): Promise<string>;
  getCurrentLocale(): Promise<string>;
  getCurrentUrl(): Promise<string>;
  getPlatformInfo(): PlatformInfo;
  
  // UI management
  refreshNativeInterface(syncEnabled?: boolean, syncType?: SyncType): Promise<void>;
  getI18nString(i18nObj: any): string;
  
  // Navigation
  openUrl(url: string): void;
  getNewTabUrl(): string;
  urlIsNativeConfigPage(url?: string): boolean;
  urlIsSupported(url: string): boolean;
  
  // Page metadata
  getPageMetadata(getFullMetadata?: boolean, pageUrl?: string): Promise<WebpageMetadata>;
  
  // Permissions
  checkOptionalNativePermissions(): Promise<boolean>;
  
  // File operations
  downloadFile(filename: string, textContents: string, displaySaveDialog?: boolean): Promise<string | void>;
  
  // Sync operations
  queueSync(sync?: Sync, command?: string, runSync?: boolean): Promise<void>;
  queueLocalResync(): Promise<void>;
  disableSync(): Promise<any>;
  
  // Event listeners
  enableNativeEventListeners(): Promise<void>;
  disableNativeEventListeners(): Promise<void>;
  
  // Update checks
  startSyncUpdateChecks(): Promise<void>;
  stopSyncUpdateChecks(): Promise<void>;
}

// Utility service interface
export interface IUtilityService {
  getBrowserName(): string;
  getSemVerAlignedVersion(version: string): string;
  getUniqueishId(): string;
  isSyncEnabled(): Promise<boolean>;
  checkForNewVersion(currentVersion: string): Promise<string | null>;
}

// Network service interface
export interface INetworkService {
  isNetworkConnectionError(error: any): boolean;
  checkNetworkConnection(): Promise<boolean>;
}

// Synchronization service interface
export interface ISyncService {
  enableSync(): Promise<void>;
  disableSync(): Promise<void>;
  executeSync(): Promise<void>;
  queueSync(sync: Sync, runSync?: boolean): Promise<void>;
  getCurrentSync(): Sync | null;
  getSyncQueueLength(): number;
}

// Telemetry service interface
export interface ITelemetryService {
  submitTelemetry(): Promise<void>;
  collectTelemetry(): Promise<any>;
}

// Upgrade service interface
export interface IUpgradeService {
  checkIfUpgradeRequired(version: string): Promise<boolean>;
  setLastUpgradeVersion(version: string): Promise<void>;
  upgrade(version: string): Promise<void>;
}

// Backup and restore service interface
export interface IBackupRestoreService {
  runAutoBackUp(): Promise<void>;
  createBackup(): Promise<string>;
  restoreBackup(backupData: string): Promise<void>;
  enableAutoBackUp(schedule: AutoBackUpSchedule): Promise<void>;
  disableAutoBackUp(): Promise<void>;
}

// Bookmark helper service interface
export interface IBookmarkHelperService {
  validateBookmarks(bookmarks: any[]): Promise<boolean>;
  cleanupBookmarks(bookmarks: any[]): Promise<any[]>;
  getBookmarksForExport(): Promise<any[]>;
}

// Bookmark ID mapper service interface
export interface IBookmarkIdMapperService {
  addMapping(localId: string, remoteId: string): Promise<void>;
  removeMapping(localId: string): Promise<void>;
  getMappings(): Promise<any[]>;
  clearMappings(): Promise<void>;
}

// Platform-specific bookmark service interface
export interface IBookmarkService {
  getNativeBookmarksAsBookmarks(): Promise<any[]>;
  enableEventListeners(): Promise<void>;
  disableEventListeners(): Promise<void>;
  createBookmark(bookmark: any): Promise<any>;
  updateBookmark(id: string, bookmark: any): Promise<any>;
  removeBookmark(id: string): Promise<void>;
}

// Alert service interface
export interface IAlertService {
  showAlert(title: string, message: string): Promise<void>;
  getCurrentAlert(): any;
}

// Working/Loading state service interface
export interface IWorkingService {
  show(): void;
  hide(): void;
  isWorking(): boolean;
}

// Service container interface for dependency management
export interface IServiceContainer {
  getService<T>(name: string): T;
  setService(name: string, service: any): void;
  isInitialized(): boolean;
  initializeServices(): Promise<void>;
}

// Message interface for service worker communication
export interface IMessageService {
  sendMessage(message: any): Promise<any>;
  handleMessage(message: any): Promise<any>;
}

// Error types that services might throw
export interface ServiceError extends Error {
  logged?: boolean;
  code?: string;
  details?: any;
}

// Service initialization options
export interface ServiceInitOptions {
  enableLogging?: boolean;
  enableTelemetry?: boolean;
  storageType?: 'local' | 'sync';
  logLevel?: LogLevel;
}

// Service factory function type
export type ServiceFactory<T> = (container: IServiceContainer, options?: ServiceInitOptions) => Promise<T>;

// Service registration interface
export interface ServiceRegistration {
  name: string;
  factory: ServiceFactory<any>;
  dependencies?: string[];
  singleton?: boolean;
}

// Event emitter interface for service communication
export interface IEventEmitter {
  on(event: string, listener: (...args: any[]) => void): void;
  off(event: string, listener: (...args: any[]) => void): void;
  emit(event: string, ...args: any[]): void;
}

// Configuration interface for services
export interface ServiceConfig {
  apiUrl?: string;
  appName?: string;
  version?: string;
  debug?: boolean;
  features?: {
    telemetry?: boolean;
    autoBackup?: boolean;
    updateChecks?: boolean;
  };
}