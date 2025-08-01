/**
 * Unit tests for PlatformService V3
 */

import { PlatformServiceV3 } from '../../modules/shared/services-v3/platform.service';
import { LogServiceV3 } from '../../modules/shared/services-v3/log.service';
import { BrowserName, PlatformType } from '../../modules/shared/global-shared.enum';
import { SyncType } from '../../modules/shared/sync/sync.enum';

// Mock browser APIs
const mockBrowser = {
  runtime: {
    getManifest: jest.fn(() => ({
      version: '1.6.0',
      version_name: '1.6.0'
    }))
  },
  i18n: {
    getUILanguage: jest.fn(() => 'en-US'),
    getMessage: jest.fn((key) => key)
  },
  tabs: {
    query: jest.fn(),
    create: jest.fn(),
    update: jest.fn()
  },
  scripting: {
    executeScript: jest.fn()
  },
  action: {
    setIcon: jest.fn(),
    setTitle: jest.fn(),
    getTitle: jest.fn()
  },
  permissions: {
    contains: jest.fn()
  },
  downloads: {
    download: jest.fn(),
    onChanged: {
      addListener: jest.fn(),
      removeListener: jest.fn()
    }
  },
  alarms: {
    create: jest.fn(),
    clear: jest.fn()
  },
  notifications: {
    create: jest.fn()
  }
};

(global as any).browser = mockBrowser;

describe('PlatformServiceV3', () => {
  let platformService: PlatformServiceV3;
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

    // Create platform service
    platformService = new PlatformServiceV3(mockLogService);

    // Reset all mocks
    jest.clearAllMocks();
  });

  describe('Constructor and Setup', () => {
    it('should create PlatformService instance', () => {
      expect(platformService).toBeInstanceOf(PlatformServiceV3);
      expect(platformService.platformName).toBe(PlatformType.Chromium);
    });

    it('should create PlatformService without log service', () => {
      const service = new PlatformServiceV3();
      expect(service).toBeInstanceOf(PlatformServiceV3);
    });

    it('should set log service after construction', () => {
      const service = new PlatformServiceV3();
      service.setLogService(mockLogService);
      // Service should now have log service set
    });
  });

  describe('Browser Information', () => {
    describe('getAppVersion', () => {
      it('should return semantic version from manifest', async () => {
        mockBrowser.runtime.getManifest.mockReturnValue({
          version: '1.6.0.123',
          version_name: '1.6.0'
        });

        const version = await platformService.getAppVersion();
        expect(version).toBe('1.6.0');
      });

      it('should handle malformed version numbers', async () => {
        mockBrowser.runtime.getManifest.mockReturnValue({
          version: '1.6',
          version_name: '1.6'
        });

        const version = await platformService.getAppVersion();
        expect(version).toBe('1.6.0');
      });
    });

    describe('getAppVersionName', () => {
      it('should return version_name from manifest', async () => {
        mockBrowser.runtime.getManifest.mockReturnValue({
          version: '1.6.0',
          version_name: '1.6.0-beta'
        });

        const versionName = await platformService.getAppVersionName();
        expect(versionName).toBe('1.6.0-beta');
      });

      it('should fallback to version if version_name not available', async () => {
        mockBrowser.runtime.getManifest.mockReturnValue({
          version: '1.6.0'
        });

        const versionName = await platformService.getAppVersionName();
        expect(versionName).toBe('1.6.0');
      });
    });

    describe('getCurrentLocale', () => {
      it('should return UI language from browser', async () => {
        mockBrowser.i18n.getUILanguage.mockReturnValue('fr-FR');

        const locale = await platformService.getCurrentLocale();
        expect(locale).toBe('fr-FR');
      });
    });

    describe('getCurrentUrl', () => {
      it('should return URL from active tab', async () => {
        mockBrowser.tabs.query.mockResolvedValue([
          { url: 'https://example.com', title: 'Example' }
        ]);

        const url = await platformService.getCurrentUrl();
        expect(url).toBe('https://example.com');
        expect(mockBrowser.tabs.query).toHaveBeenCalledWith({ 
          currentWindow: true, 
          active: true 
        });
      });

      it('should return empty string when no active tab', async () => {
        mockBrowser.tabs.query.mockResolvedValue([]);

        const url = await platformService.getCurrentUrl();
        expect(url).toBe('');
      });

      it('should handle tabs.query errors', async () => {
        mockBrowser.tabs.query.mockRejectedValue(new Error('Tab access denied'));

        const url = await platformService.getCurrentUrl();
        expect(url).toBe('');
        expect(mockLogService.logError).toHaveBeenCalled();
      });
    });

    describe('getPlatformInfo', () => {
      it('should detect Chrome browser', () => {
        Object.defineProperty(navigator, 'userAgent', {
          value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
          configurable: true
        });

        const info = platformService.getPlatformInfo();
        expect(info.browser).toBe('chrome');
        expect(info.browserVersion).toBe('91.0');
        expect(info.device).toBe('Windows');
      });

      it('should detect Edge browser', () => {
        Object.defineProperty(navigator, 'userAgent', {
          value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36 Edg/91.0.864.59',
          configurable: true
        });

        const info = platformService.getPlatformInfo();
        expect(info.browser).toBe('edge');
        expect(info.browserVersion).toBe('91.0');
      });

      it('should detect macOS', () => {
        Object.defineProperty(navigator, 'userAgent', {
          value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
          configurable: true
        });

        const info = platformService.getPlatformInfo();
        expect(info.device).toBe('macOS');
      });
    });
  });

  describe('UI Management', () => {
    describe('refreshNativeInterface', () => {
      beforeEach(() => {
        mockBrowser.action.getTitle.mockResolvedValue('xBrowserSync');
      });

      it('should update icon and title when sync enabled', async () => {
        await platformService.refreshNativeInterface(true);

        expect(mockBrowser.action.setIcon).toHaveBeenCalledWith({
          path: 'assets/synced.png'
        });
        expect(mockBrowser.action.setTitle).toHaveBeenCalledWith({
          title: expect.stringContaining('Synced')
        });
      });

      it('should update icon and title when sync disabled', async () => {
        await platformService.refreshNativeInterface(false);

        expect(mockBrowser.action.setIcon).toHaveBeenCalledWith({
          path: 'assets/notsynced.png'
        });
        expect(mockBrowser.action.setTitle).toHaveBeenCalledWith({
          title: expect.stringContaining('Not Synced')
        });
      });

      it('should show syncing status during sync', async () => {
        await platformService.refreshNativeInterface(true, SyncType.Push);

        expect(mockBrowser.action.setIcon).toHaveBeenCalledWith({
          path: 'assets/uploading.png'
        });
        expect(mockBrowser.action.setTitle).toHaveBeenCalledWith({
          title: expect.stringContaining('Syncing')
        });
      });

      it('should show downloading icon for local sync', async () => {
        await platformService.refreshNativeInterface(true, SyncType.Local);

        expect(mockBrowser.action.setIcon).toHaveBeenCalledWith({
          path: 'assets/downloading.png'
        });
      });

      it('should not update if title unchanged', async () => {
        mockBrowser.action.getTitle.mockResolvedValue('xBrowserSync (Synced)');

        await platformService.refreshNativeInterface(true);

        expect(mockBrowser.action.setIcon).not.toHaveBeenCalled();
        expect(mockBrowser.action.setTitle).not.toHaveBeenCalled();
      });

      it('should handle refresh interface errors', async () => {
        mockBrowser.action.getTitle.mockRejectedValue(new Error('Action error'));

        await platformService.refreshNativeInterface(true);
        expect(mockLogService.logError).toHaveBeenCalled();
      });
    });

    describe('getI18nString', () => {
      it('should return localized string', () => {
        mockBrowser.i18n.getMessage.mockReturnValue('Localized Text');
        
        const i18nObj = {
          key: 'test_key',
          default: 'Default Text'
        };

        const result = platformService.getI18nString(i18nObj);
        expect(result).toBe('Localized Text');
        expect(mockBrowser.i18n.getMessage).toHaveBeenCalledWith('test_key_Default');
      });

      it('should fallback to default when i18n fails', () => {
        mockBrowser.i18n.getMessage.mockReturnValue('');
        
        const i18nObj = {
          key: 'test_key',
          default: 'Default Text'
        };

        const result = platformService.getI18nString(i18nObj);
        expect(result).toBe('Default Text');
      });

      it('should use platform-specific strings for Edge', () => {
        // Mock Edge user agent
        Object.defineProperty(navigator, 'userAgent', {
          value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Edg/91.0.864.59',
          configurable: true
        });

        mockBrowser.i18n.getMessage.mockReturnValue('Edge-specific text');
        
        const i18nObj = {
          key: 'test_key',
          default: 'Default Text',
          edge: 'Edge Text'
        };

        const result = platformService.getI18nString(i18nObj);
        expect(mockBrowser.i18n.getMessage).toHaveBeenCalledWith('test_key_edge');
      });
    });
  });

  describe('Navigation', () => {
    describe('openUrl', () => {
      beforeEach(() => {
        mockBrowser.tabs.query.mockResolvedValue([
          { id: 1, url: 'chrome://newtab/', title: 'New Tab' }
        ]);
      });

      it('should open URL in current tab if new tab', async () => {
        platformService.openUrl('https://example.com');

        await new Promise(resolve => setTimeout(resolve, 0));

        expect(mockBrowser.tabs.update).toHaveBeenCalledWith(1, { 
          url: 'https://example.com' 
        });
      });

      it('should create new tab for URL when current tab has content', async () => {
        mockBrowser.tabs.query.mockResolvedValue([
          { id: 1, url: 'https://google.com', title: 'Google' }
        ]);

        platformService.openUrl('https://example.com');

        await new Promise(resolve => setTimeout(resolve, 0));

        expect(mockBrowser.tabs.create).toHaveBeenCalledWith({
          url: 'https://example.com'
        });
      });

      it('should handle unsupported URLs', () => {
        platformService.openUrl('invalid-url');

        expect(mockLogService.logInfo).toHaveBeenCalledWith(
          'Attempted to navigate to unsupported url: invalid-url'
        );
      });

      it('should handle tabs query errors', async () => {
        mockBrowser.tabs.query.mockRejectedValue(new Error('Tab error'));

        platformService.openUrl('https://example.com');

        await new Promise(resolve => setTimeout(resolve, 0));

        expect(mockBrowser.tabs.create).toHaveBeenCalled();
      });
    });

    describe('getNewTabUrl', () => {
      it('should return Chrome new tab URL by default', () => {
        const url = platformService.getNewTabUrl();
        expect(url).toBe('chrome://newtab/');
      });

      it('should return Edge new tab URL for Edge browser', () => {
        Object.defineProperty(navigator, 'userAgent', {
          value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Edg/91.0.864.59',
          configurable: true
        });

        const url = platformService.getNewTabUrl();
        expect(url).toBe('edge://newtab/');
      });
    });

    describe('urlIsNativeConfigPage', () => {
      it('should detect Chrome config pages', () => {
        expect(platformService.urlIsNativeConfigPage('chrome://settings')).toBe(true);
        expect(platformService.urlIsNativeConfigPage('chrome://extensions')).toBe(true);
        expect(platformService.urlIsNativeConfigPage('https://example.com')).toBe(false);
      });

      it('should detect Edge config pages', () => {
        expect(platformService.urlIsNativeConfigPage('edge://settings')).toBe(true);
        expect(platformService.urlIsNativeConfigPage('edge://extensions')).toBe(true);
      });

      it('should handle undefined URLs', () => {
        expect(platformService.urlIsNativeConfigPage(undefined)).toBe(false);
      });
    });

    describe('urlIsSupported', () => {
      it('should validate supported URL schemes', () => {
        expect(platformService.urlIsSupported('https://example.com')).toBe(true);
        expect(platformService.urlIsSupported('http://example.com')).toBe(true);
        expect(platformService.urlIsSupported('ftp://example.com')).toBe(true);
        expect(platformService.urlIsSupported('chrome://settings')).toBe(true);
      });

      it('should reject unsupported URLs', () => {
        expect(platformService.urlIsSupported('invalid-url')).toBe(false);
        expect(platformService.urlIsSupported('')).toBe(false);
      });
    });
  });

  describe('Page Metadata', () => {
    describe('getPageMetadata', () => {
      beforeEach(() => {
        mockBrowser.tabs.query.mockResolvedValue([
          { 
            id: 1, 
            url: 'https://example.com', 
            title: 'Example Site',
            active: true
          }
        ]);
      });

      it('should return basic metadata from tab', async () => {
        const metadata = await platformService.getPageMetadata(false);

        expect(metadata).toEqual({
          title: 'Example Site',
          url: 'https://example.com'
        });
      });

      it('should not fetch full metadata for native pages', async () => {
        mockBrowser.tabs.query.mockResolvedValue([
          { 
            id: 1, 
            url: 'chrome://settings', 
            title: 'Settings'
          }
        ]);

        const metadata = await platformService.getPageMetadata(true);

        expect(metadata.title).toBe('Settings');
        expect(mockBrowser.scripting.executeScript).not.toHaveBeenCalled();
      });

      it('should execute content script for full metadata', async () => {
        mockBrowser.scripting.executeScript
          .mockResolvedValueOnce(undefined) // Script injection
          .mockResolvedValueOnce([{ 
            result: { 
              title: 'Enhanced Title',
              description: 'Page description',
              tags: 'tag1,tag2'
            }
          }]); // Script execution

        const metadata = await platformService.getPageMetadata(true);

        expect(metadata).toEqual({
          title: 'Enhanced Title',
          url: 'https://example.com',
          description: 'Page description',
          tags: 'tag1,tag2'
        });
      });

      it('should handle content script errors gracefully', async () => {
        mockBrowser.scripting.executeScript.mockRejectedValue(new Error('Script failed'));

        const metadata = await platformService.getPageMetadata(true);

        expect(metadata).toEqual({
          title: 'Example Site',
          url: 'https://example.com'
        });
        expect(mockLogService.logWarning).toHaveBeenCalled();
      });

      it('should handle no active tab', async () => {
        mockBrowser.tabs.query.mockResolvedValue([]);

        const metadata = await platformService.getPageMetadata();

        expect(metadata).toEqual({ title: '', url: '' });
        expect(mockLogService.logError).toHaveBeenCalled();
      });
    });
  });

  describe('Permissions', () => {
    describe('checkOptionalNativePermissions', () => {
      it('should check if optional permissions are granted', async () => {
        mockBrowser.permissions.contains.mockResolvedValue(true);

        const hasPermissions = await platformService.checkOptionalNativePermissions();

        expect(hasPermissions).toBe(true);
        expect(mockBrowser.permissions.contains).toHaveBeenCalledWith({
          origins: ['http://*/', 'https://*/']
        });
      });

      it('should handle permission check errors', async () => {
        mockBrowser.permissions.contains.mockRejectedValue(new Error('Permission error'));

        const hasPermissions = await platformService.checkOptionalNativePermissions();

        expect(hasPermissions).toBe(false);
        expect(mockLogService.logError).toHaveBeenCalled();
      });
    });
  });

  describe('File Operations', () => {
    describe('downloadFile', () => {
      it('should download file successfully', async () => {
        const downloadId = 123;
        mockBrowser.downloads.download.mockResolvedValue(downloadId);

        const downloadPromise = platformService.downloadFile('test.txt', 'file content');

        // Simulate download completion
        const onChangedHandler = mockBrowser.downloads.onChanged.addListener.mock.calls[0][0];
        onChangedHandler({ id: downloadId, state: { current: 'complete' } });

        const result = await downloadPromise;
        expect(result).toBe('test.txt');
      });

      it('should handle download cancellation', async () => {
        const downloadId = 123;
        mockBrowser.downloads.download.mockResolvedValue(downloadId);

        const downloadPromise = platformService.downloadFile('test.txt', 'file content');

        // Simulate download cancellation
        const onChangedHandler = mockBrowser.downloads.onChanged.addListener.mock.calls[0][0];
        onChangedHandler({ 
          id: downloadId, 
          state: { current: 'interrupted' },
          error: { current: 'USER_CANCELED' }
        });

        const result = await downloadPromise;
        expect(result).toBeUndefined();
      });

      it('should handle download failure', async () => {
        const downloadId = 123;
        mockBrowser.downloads.download.mockResolvedValue(downloadId);

        const downloadPromise = platformService.downloadFile('test.txt', 'file content');

        // Simulate download failure
        const onChangedHandler = mockBrowser.downloads.onChanged.addListener.mock.calls[0][0];
        onChangedHandler({ 
          id: downloadId, 
          state: { current: 'interrupted' },
          error: { current: 'FILE_FAILED' }
        });

        await expect(downloadPromise).rejects.toThrow('Download failed');
      });

      it('should validate required parameters', async () => {
        await expect(platformService.downloadFile('', 'content')).rejects.toThrow('Missing filename or contents');
        await expect(platformService.downloadFile('file.txt', '')).rejects.toThrow('Missing filename or contents');
      });
    });
  });

  describe('Update Checks', () => {
    describe('startSyncUpdateChecks', () => {
      it('should create periodic alarm for sync updates', async () => {
        mockBrowser.alarms.clear.mockResolvedValue(true);
        mockBrowser.alarms.create.mockResolvedValue();

        await platformService.startSyncUpdateChecks();

        expect(mockBrowser.alarms.clear).toHaveBeenCalledWith('ALARM_SYNC_UPDATES_CHECK');
        expect(mockBrowser.alarms.create).toHaveBeenCalledWith('ALARM_SYNC_UPDATES_CHECK', {
          periodInMinutes: 15
        });
        expect(mockLogService.logInfo).toHaveBeenCalledWith('Sync update checks enabled');
      });

      it('should handle alarm creation errors', async () => {
        mockBrowser.alarms.create.mockRejectedValue(new Error('Alarm failed'));

        await expect(platformService.startSyncUpdateChecks()).rejects.toThrow('Alarm failed');
        expect(mockLogService.logError).toHaveBeenCalled();
      });
    });

    describe('stopSyncUpdateChecks', () => {
      it('should clear sync update alarm', async () => {
        mockBrowser.alarms.clear.mockResolvedValue(true);

        await platformService.stopSyncUpdateChecks();

        expect(mockBrowser.alarms.clear).toHaveBeenCalledWith('ALARM_SYNC_UPDATES_CHECK');
        expect(mockLogService.logInfo).toHaveBeenCalledWith('Sync update checks disabled');
      });

      it('should handle alarm clear errors', async () => {
        mockBrowser.alarms.clear.mockRejectedValue(new Error('Clear failed'));

        await platformService.stopSyncUpdateChecks();
        expect(mockLogService.logError).toHaveBeenCalled();
      });
    });
  });
});