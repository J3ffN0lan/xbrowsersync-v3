/**
 * Manifest V3 SettingsService Implementation
 * Angular-free settings service for application configuration
 */

import { ISettingsService, IStoreService, ILogService } from '../interfaces/service-interfaces';
import { StoreKey } from '../store/store.enum';
import { AllSettings } from '../settings/settings.interface';

export class SettingsServiceV3 implements ISettingsService {
  private storeService: IStoreService | null = null;
  private logService: ILogService | null = null;
  
  // Cache for dark mode setting (commonly accessed)
  private _darkMode: boolean | null = null;

  constructor(storeService?: IStoreService, logService?: ILogService) {
    this.storeService = storeService || null;
    this.logService = logService || null;
  }

  setStoreService(storeService: IStoreService): void {
    this.storeService = storeService;
  }

  setLogService(logService: ILogService): void {
    this.logService = logService;
  }

  // Get all settings at once
  async all(): Promise<AllSettings> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      const settingsData = await this.storeService.get([
        StoreKey.AlternateSearchBarPosition,
        StoreKey.AutoFetchMetadata,
        StoreKey.CheckForAppUpdates,
        StoreKey.DarkModeEnabled,
        StoreKey.DefaultToFolderView,
        StoreKey.SyncBookmarksToolbar,
        StoreKey.TelemetryEnabled
      ]);

      return {
        alternateSearchBarPosition: settingsData[StoreKey.AlternateSearchBarPosition] || false,
        autoFetchMetadata: settingsData[StoreKey.AutoFetchMetadata] !== false, // Default true
        checkForAppUpdates: settingsData[StoreKey.CheckForAppUpdates] !== false, // Default true
        darkModeEnabled: settingsData[StoreKey.DarkModeEnabled] || false,
        defaultToFolderView: settingsData[StoreKey.DefaultToFolderView] || false,
        syncBookmarksToolbar: settingsData[StoreKey.SyncBookmarksToolbar] || false,
        telemetryEnabled: settingsData[StoreKey.TelemetryEnabled] !== false // Default true
      };
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to get all settings');
      throw error;
    }
  }

  // Alternate search bar position
  async alternateSearchBarPosition(newValue?: boolean): Promise<boolean> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      if (newValue === undefined) {
        // Get current value
        return await this.storeService.get<boolean>(StoreKey.AlternateSearchBarPosition) || false;
      }

      // Set new value
      await this.storeService.set(StoreKey.AlternateSearchBarPosition, newValue);
      await this.logService?.logInfo(`Search bar position setting: ${newValue ? 'enabled' : 'disabled'}`);
      return newValue;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to handle alternateSearchBarPosition setting');
      throw error;
    }
  }

  // Auto-fetch metadata
  async autoFetchMetadata(newValue?: boolean): Promise<boolean> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      if (newValue === undefined) {
        // Get current value (default true)
        const value = await this.storeService.get<boolean>(StoreKey.AutoFetchMetadata);
        return value !== false; // Default to true if undefined
      }

      // Set new value
      await this.storeService.set(StoreKey.AutoFetchMetadata, newValue);
      await this.logService?.logInfo(`Auto-fetch metadata setting: ${newValue ? 'enabled' : 'disabled'}`);
      return newValue;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to handle autoFetchMetadata setting');
      throw error;
    }
  }

  // Check for app updates
  async checkForAppUpdates(newValue?: boolean): Promise<boolean> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      if (newValue === undefined) {
        // Get current value (default true)
        const value = await this.storeService.get<boolean>(StoreKey.CheckForAppUpdates);
        return value !== false; // Default to true if undefined
      }

      // Set new value
      await this.storeService.set(StoreKey.CheckForAppUpdates, newValue);
      await this.logService?.logInfo(`Check for app updates setting: ${newValue ? 'enabled' : 'disabled'}`);
      return newValue;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to handle checkForAppUpdates setting');
      throw error;
    }
  }

  // Dark mode enabled
  async darkModeEnabled(newValue?: boolean): Promise<boolean> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      if (newValue === undefined) {
        // Get current value from cache or storage
        if (this._darkMode !== null) {
          return this._darkMode;
        }

        const value = await this.storeService.get<boolean>(StoreKey.DarkModeEnabled) || false;
        this._darkMode = value;
        return value;
      }

      // Set new value
      await this.storeService.set(StoreKey.DarkModeEnabled, newValue);
      this._darkMode = newValue; // Update cache
      await this.logService?.logInfo(`Dark mode setting: ${newValue ? 'enabled' : 'disabled'}`);
      return newValue;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to handle darkModeEnabled setting');
      throw error;
    }
  }

  // Default to folder view
  async defaultToFolderView(newValue?: boolean): Promise<boolean> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      if (newValue === undefined) {
        // Get current value
        return await this.storeService.get<boolean>(StoreKey.DefaultToFolderView) || false;
      }

      // Set new value
      await this.storeService.set(StoreKey.DefaultToFolderView, newValue);
      await this.logService?.logInfo(`Folder view setting: ${newValue ? 'enabled' : 'disabled'}`);
      return newValue;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to handle defaultToFolderView setting');
      throw error;
    }
  }

  // Sync bookmarks toolbar
  async syncBookmarksToolbar(newValue?: boolean): Promise<boolean> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      if (newValue === undefined) {
        // Get current value
        return await this.storeService.get<boolean>(StoreKey.SyncBookmarksToolbar) || false;
      }

      // Set new value
      await this.storeService.set(StoreKey.SyncBookmarksToolbar, newValue);
      await this.logService?.logInfo(`Toolbar sync setting: ${newValue ? 'enabled' : 'disabled'}`);
      return newValue;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to handle syncBookmarksToolbar setting');
      throw error;
    }
  }

  // Telemetry enabled
  async telemetryEnabled(newValue?: boolean): Promise<boolean> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      if (newValue === undefined) {
        // Get current value (default true)
        const value = await this.storeService.get<boolean>(StoreKey.TelemetryEnabled);
        return value !== false; // Default to true if undefined
      }

      // Set new value
      await this.storeService.set(StoreKey.TelemetryEnabled, newValue);
      await this.logService?.logInfo(`Telemetry setting: ${newValue ? 'enabled' : 'disabled'}`);
      return newValue;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to handle telemetryEnabled setting');
      throw error;
    }
  }

  // Utility methods for settings management

  // Reset all settings to defaults
  async resetToDefaults(): Promise<void> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      await Promise.all([
        this.storeService.set(StoreKey.AlternateSearchBarPosition, false),
        this.storeService.set(StoreKey.AutoFetchMetadata, true),
        this.storeService.set(StoreKey.CheckForAppUpdates, true),
        this.storeService.set(StoreKey.DarkModeEnabled, false),
        this.storeService.set(StoreKey.DefaultToFolderView, false),
        this.storeService.set(StoreKey.SyncBookmarksToolbar, false),
        this.storeService.set(StoreKey.TelemetryEnabled, true)
      ]);

      // Clear cache
      this._darkMode = null;

      await this.logService?.logInfo('All settings reset to defaults');
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to reset settings to defaults');
      throw error;
    }
  }

  // Export settings for backup
  async exportSettings(): Promise<Record<string, any>> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      const allSettings = await this.all();
      await this.logService?.logInfo('Settings exported successfully');
      return allSettings;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to export settings');
      throw error;
    }
  }

  // Import settings for restore
  async importSettings(settings: Partial<AllSettings>): Promise<void> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      const updates: Promise<void>[] = [];

      if (settings.alternateSearchBarPosition !== undefined) {
        updates.push(this.alternateSearchBarPosition(settings.alternateSearchBarPosition).then(() => {}));
      }
      if (settings.autoFetchMetadata !== undefined) {
        updates.push(this.autoFetchMetadata(settings.autoFetchMetadata).then(() => {}));
      }
      if (settings.checkForAppUpdates !== undefined) {
        updates.push(this.checkForAppUpdates(settings.checkForAppUpdates).then(() => {}));
      }
      if (settings.darkModeEnabled !== undefined) {
        updates.push(this.darkModeEnabled(settings.darkModeEnabled).then(() => {}));
      }
      if (settings.defaultToFolderView !== undefined) {
        updates.push(this.defaultToFolderView(settings.defaultToFolderView).then(() => {}));
      }
      if (settings.syncBookmarksToolbar !== undefined) {
        updates.push(this.syncBookmarksToolbar(settings.syncBookmarksToolbar).then(() => {}));
      }
      if (settings.telemetryEnabled !== undefined) {
        updates.push(this.telemetryEnabled(settings.telemetryEnabled).then(() => {}));
      }

      await Promise.all(updates);
      await this.logService?.logInfo('Settings imported successfully');
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to import settings');
      throw error;
    }
  }

  // Get cached dark mode value (commonly accessed)
  getCachedDarkMode(): boolean | null {
    return this._darkMode;
  }

  // Clear settings cache
  clearCache(): void {
    this._darkMode = null;
  }

  // Batch update multiple settings
  async batchUpdate(settings: Partial<AllSettings>): Promise<AllSettings> {
    await this.importSettings(settings);
    return await this.all();
  }
}