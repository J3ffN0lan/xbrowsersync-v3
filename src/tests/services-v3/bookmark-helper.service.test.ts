/**
 * Unit tests for BookmarkHelperService V3
 */

import { BookmarkHelperServiceV3 } from '../../modules/shared/services-v3/bookmark-helper.service';
import { StoreServiceV3 } from '../../modules/shared/services-v3/store.service';
import { LogServiceV3 } from '../../modules/shared/services-v3/log.service';
import { UtilityServiceV3 } from '../../modules/shared/services-v3/utility.service';
import { Bookmark, BookmarkSearchQuery } from '../../modules/shared/bookmark/bookmark.interface';
import { BookmarkType, BookmarkContainer } from '../../modules/shared/bookmark/bookmark.enum';
import { StoreKey } from '../../modules/shared/store/store.enum';
import Globals from '../../modules/shared/global-shared.constants';
import { createMockStorage } from '../setup/test-setup';

// Mock browser storage
const mockStorage = createMockStorage();
(global as any).browser = {
  storage: {
    local: mockStorage
  }
};

describe('BookmarkHelperServiceV3', () => {
  let bookmarkHelperService: BookmarkHelperServiceV3;
  let mockStoreService: jest.Mocked<StoreServiceV3>;
  let mockLogService: jest.Mocked<LogServiceV3>;
  let mockUtilityService: jest.Mocked<UtilityServiceV3>;

  beforeEach(() => {
    // Create mock services
    mockStoreService = {
      get: jest.fn(),
      set: jest.fn(),
      remove: jest.fn(),
      keys: jest.fn(),
      clear: jest.fn(),
      init: jest.fn(),
      isInitialized: jest.fn(),
      setLogService: jest.fn(),
      getStorageUsage: jest.fn(),
      exportAllData: jest.fn(),
      importData: jest.fn(),
      validateStore: jest.fn()
    } as any;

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

    mockUtilityService = {
      getBrowserName: jest.fn(),
      getSemVerAlignedVersion: jest.fn(),
      getUniqueishId: jest.fn(() => 'unique-id-123'),
      isSyncEnabled: jest.fn(),
      checkForNewVersion: jest.fn(),
      checkSyncCredentialsExist: jest.fn(),
      getSyncVersion: jest.fn(),
      syncIdIsValid: jest.fn(),
      filterFalsyValues: jest.fn(arr => arr.filter(x => x)),
      sortWords: jest.fn(words => [...new Set(words)].sort()),
      splitTextIntoWords: jest.fn(text => (text || '').toLowerCase().split(/\W+/).filter(w => w.length > 0)),
      getTagArrayFromText: jest.fn(),
      stringsAreEquivalent: jest.fn(),
      stripTags: jest.fn(),
      trimToNearestWord: jest.fn(),
      getDateTimeString: jest.fn(),
      parseUrl: jest.fn(),
      isMobilePlatform: jest.fn(),
      stopEventPropagation: jest.fn(),
      asyncWhile: jest.fn(),
      isTextInput: jest.fn(),
      getInstallationId: jest.fn(),
      compareVersions: jest.fn(),
      uuidv4: jest.fn()
    } as any;

    // Create bookmark helper service with mocked dependencies
    bookmarkHelperService = new BookmarkHelperServiceV3(
      mockStoreService,
      mockLogService,
      mockUtilityService
    );

    // Reset all mocks
    jest.clearAllMocks();
    mockStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('Constructor and Setup', () => {
    it('should create BookmarkHelperService instance', () => {
      expect(bookmarkHelperService).toBeInstanceOf(BookmarkHelperServiceV3);
    });

    it('should create BookmarkHelperService without dependencies', () => {
      const serviceWithoutDeps = new BookmarkHelperServiceV3();
      expect(serviceWithoutDeps).toBeInstanceOf(BookmarkHelperServiceV3);
    });

    it('should set services after construction', () => {
      const service = new BookmarkHelperServiceV3();
      service.setStoreService(mockStoreService);
      service.setLogService(mockLogService);
      service.setUtilityService(mockUtilityService);
      // Services should now be set
    });
  });

  describe('validateBookmarks()', () => {
    it('should validate valid bookmark array', async () => {
      const validBookmarks = [
        { id: 1, title: 'Test Bookmark', url: 'https://example.com' },
        { id: 2, title: 'Test Folder', children: [] }
      ];

      const result = await bookmarkHelperService.validateBookmarks(validBookmarks);

      expect(result).toBe(true);
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Bookmarks validation passed');
    });

    it('should reject non-array input', async () => {
      const result = await bookmarkHelperService.validateBookmarks('not-an-array' as any);

      expect(result).toBe(false);
      expect(mockLogService.logWarning).toHaveBeenCalledWith('Bookmarks validation failed: not an array');
    });

    it('should reject invalid bookmark structure', async () => {
      const invalidBookmarks = [
        { id: 1 }, // Missing title
        { title: 'Valid', url: 'https://example.com' }
      ];

      const result = await bookmarkHelperService.validateBookmarks(invalidBookmarks);

      expect(result).toBe(false);
      expect(mockLogService.logWarning).toHaveBeenCalledWith('Bookmarks validation failed: invalid structure');
    });

    it('should handle validation errors', async () => {
      const error = new Error('Validation error');
      // Force an error by making the method throw
      jest.spyOn(bookmarkHelperService as any, 'validateBookmarkStructure').mockImplementation(() => {
        throw error;
      });

      const result = await bookmarkHelperService.validateBookmarks([]);

      expect(result).toBe(false);
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Error during bookmark validation');
    });
  });

  describe('cleanupBookmarks()', () => {
    it('should clean up valid bookmarks', async () => {
      const bookmarks = [
        { id: 1, title: 'Test', url: 'https://example.com', invalidProp: 'remove' },
        { id: 2, title: 'Folder', children: [], description: '' }
      ];

      const result = await bookmarkHelperService.cleanupBookmarks(bookmarks);

      expect(result).toHaveLength(2);
      expect(result[0]).not.toHaveProperty('invalidProp');
      expect(result[1]).not.toHaveProperty('description'); // Empty description should be removed
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Cleaned 2 bookmarks');
    });

    it('should return empty array for non-array input', async () => {
      const result = await bookmarkHelperService.cleanupBookmarks('not-an-array' as any);

      expect(result).toEqual([]);
    });

    it('should handle cleanup errors gracefully', async () => {
      const error = new Error('Cleanup error');
      jest.spyOn(bookmarkHelperService, 'cleanAllBookmarks').mockImplementation(() => {
        throw error;
      });

      const bookmarks = [{ id: 1, title: 'Test' }];
      const result = await bookmarkHelperService.cleanupBookmarks(bookmarks);

      expect(result).toBe(bookmarks); // Should return original on error
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Error during bookmark cleanup');
    });
  });

  describe('getBookmarksForExport()', () => {
    it('should get bookmarks for export', async () => {
      const cachedBookmarks = [
        { id: 1, title: 'Test', url: 'https://example.com' }
      ];
      mockStoreService.get.mockResolvedValue('encrypted-bookmarks');
      // Mock getCachedBookmarks to return test data
      jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockResolvedValue(cachedBookmarks);

      const result = await bookmarkHelperService.getBookmarksForExport();

      expect(result).toEqual(cachedBookmarks);
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Prepared 1 bookmarks for export');
    });

    it('should return empty array when no bookmarks', async () => {
      jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockResolvedValue(undefined);

      const result = await bookmarkHelperService.getBookmarksForExport();

      expect(result).toEqual([]);
    });

    it('should handle export errors', async () => {
      const error = new Error('Export error');
      jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockRejectedValue(error);

      const result = await bookmarkHelperService.getBookmarksForExport();

      expect(result).toEqual([]);
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to get bookmarks for export');
    });
  });

  describe('cleanBookmark()', () => {
    it('should clean bookmark with valid properties', () => {
      const bookmark: Bookmark = {
        id: 1,
        title: 'Test Bookmark',
        url: 'https://example.com',
        description: 'A test bookmark',
        tags: ['test', 'bookmark'],
        invalidProp: 'should be removed'
      } as any;

      const result = bookmarkHelperService.cleanBookmark(bookmark);

      expect(result).toEqual({
        id: 1,
        title: 'Test Bookmark',
        url: 'https://example.com',
        description: 'A test bookmark',
        tags: ['test', 'bookmark']
      });
    });

    it('should remove empty description', () => {
      const bookmark: Bookmark = {
        id: 1,
        title: 'Test',
        description: '   '
      };

      const result = bookmarkHelperService.cleanBookmark(bookmark);

      expect(result).not.toHaveProperty('description');
    });

    it('should remove empty tags array', () => {
      const bookmark: Bookmark = {
        id: 1,
        title: 'Test',
        tags: []
      };

      const result = bookmarkHelperService.cleanBookmark(bookmark);

      expect(result).not.toHaveProperty('tags');
    });

    it('should preserve children array even if empty', () => {
      const bookmark: Bookmark = {
        id: 1,
        title: 'Folder',
        children: []
      };

      const result = bookmarkHelperService.cleanBookmark(bookmark);

      expect(result).toHaveProperty('children');
      expect(result.children).toEqual([]);
    });
  });

  describe('getBookmarkType()', () => {
    it('should identify bookmark containers', () => {
      const menuContainer: Bookmark = { title: BookmarkContainer.Menu, children: [] };
      const toolbarContainer: Bookmark = { title: BookmarkContainer.Toolbar, children: [] };
      const otherContainer: Bookmark = { title: BookmarkContainer.Other, children: [] };

      expect(bookmarkHelperService.getBookmarkType(menuContainer)).toBe(BookmarkType.Container);
      expect(bookmarkHelperService.getBookmarkType(toolbarContainer)).toBe(BookmarkType.Container);
      expect(bookmarkHelperService.getBookmarkType(otherContainer)).toBe(BookmarkType.Container);
    });

    it('should identify folders', () => {
      const folder: Bookmark = { title: 'My Folder', children: [] };

      expect(bookmarkHelperService.getBookmarkType(folder)).toBe(BookmarkType.Folder);
    });

    it('should identify separators', () => {
      const separator: Bookmark = { title: '', url: Globals.Bookmarks.SeparatorUrl };

      expect(bookmarkHelperService.getBookmarkType(separator)).toBe(BookmarkType.Separator);
    });

    it('should identify regular bookmarks', () => {
      const bookmark: Bookmark = { title: 'Test', url: 'https://example.com' };

      expect(bookmarkHelperService.getBookmarkType(bookmark)).toBe(BookmarkType.Bookmark);
    });
  });

  describe('getBookmarkTitleForDisplay()', () => {
    it('should return title for regular bookmark', () => {
      const bookmark: Bookmark = { title: 'Test Bookmark', url: 'https://example.com' };

      const result = bookmarkHelperService.getBookmarkTitleForDisplay(bookmark);

      expect(result).toBe('Test Bookmark');
    });

    it('should return URL when title is empty', () => {
      const bookmark: Bookmark = { title: '', url: 'https://example.com' };

      const result = bookmarkHelperService.getBookmarkTitleForDisplay(bookmark);

      expect(result).toBe('example.com');
    });

    it('should return container title for containers', () => {
      const menuContainer: Bookmark = { title: BookmarkContainer.Menu, children: [] };

      const result = bookmarkHelperService.getBookmarkTitleForDisplay(menuContainer);

      expect(result).toBe('Bookmarks Menu');
    });

    it('should return folder title', () => {
      const folder: Bookmark = { title: 'My Folder', children: [] };

      const result = bookmarkHelperService.getBookmarkTitleForDisplay(folder);

      expect(result).toBe('My Folder');
    });
  });

  describe('findBookmarkById()', () => {
    const testBookmarks: Bookmark[] = [
      {
        id: 1,
        title: 'Folder 1',
        children: [
          { id: 2, title: 'Bookmark 1', url: 'https://example1.com' },
          { id: 3, title: 'Bookmark 2', url: 'https://example2.com' }
        ]
      },
      { id: 4, title: 'Bookmark 3', url: 'https://example3.com' }
    ];

    it('should find bookmark at root level', () => {
      const result = bookmarkHelperService.findBookmarkById(4, testBookmarks);

      expect(result).toEqual({ id: 4, title: 'Bookmark 3', url: 'https://example3.com' });
    });

    it('should find bookmark in nested folder', () => {
      const result = bookmarkHelperService.findBookmarkById(2, testBookmarks);

      expect(result).toEqual({ id: 2, title: 'Bookmark 1', url: 'https://example1.com' });
    });

    it('should return undefined for non-existent id', () => {
      const result = bookmarkHelperService.findBookmarkById(999, testBookmarks);

      expect(result).toBeUndefined();
    });

    it('should return undefined for undefined id', () => {
      const result = bookmarkHelperService.findBookmarkById(undefined as any, testBookmarks);

      expect(result).toBeUndefined();
    });
  });

  describe('getBookmarkById()', () => {
    it('should get bookmark by id from cached bookmarks', async () => {
      const cachedBookmarks = [
        { id: 1, title: 'Test', url: 'https://example.com' }
      ];
      jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockResolvedValue(cachedBookmarks);

      const result = await bookmarkHelperService.getBookmarkById(1);

      expect(result).toEqual(cachedBookmarks[0]);
    });

    it('should return undefined when no cached bookmarks', async () => {
      jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockResolvedValue(undefined);

      const result = await bookmarkHelperService.getBookmarkById(1);

      expect(result).toBeUndefined();
    });

    it('should return undefined when bookmark not found', async () => {
      const cachedBookmarks = [
        { id: 1, title: 'Test', url: 'https://example.com' }
      ];
      jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockResolvedValue(cachedBookmarks);

      const result = await bookmarkHelperService.getBookmarkById(999);

      expect(result).toBeUndefined();
    });
  });

  describe('getCachedBookmarks()', () => {
    it('should return cached bookmarks when available', async () => {
      const encryptedBookmarks = 'encrypted-data';
      const cachedBookmarks = [{ id: 1, title: 'Test' }];
      
      bookmarkHelperService['cachedBookmarks_encrypted'] = encryptedBookmarks;
      bookmarkHelperService['cachedBookmarks_plain'] = cachedBookmarks;
      mockStoreService.get.mockResolvedValue(encryptedBookmarks);

      const result = await bookmarkHelperService.getCachedBookmarks();

      // Should return a copy of cached bookmarks
      expect(result).toEqual(cachedBookmarks);
      expect(result).not.toBe(cachedBookmarks); // Should be a copy
    });

    it('should return empty array when no encrypted bookmarks in store', async () => {
      mockStoreService.get.mockResolvedValue(undefined);

      const result = await bookmarkHelperService.getCachedBookmarks();

      expect(result).toEqual([]);
    });

    it('should handle missing store service', async () => {
      const serviceWithoutStore = new BookmarkHelperServiceV3();

      await expect(serviceWithoutStore.getCachedBookmarks()).rejects.toThrow('Store service not available');
    });

    it('should handle get cached bookmarks errors', async () => {
      const error = new Error('Storage error');
      mockStoreService.get.mockRejectedValue(error);

      const result = await bookmarkHelperService.getCachedBookmarks();

      expect(result).toEqual([]);
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to get cached bookmarks');
    });

    it('should warn about missing decryption', async () => {
      mockStoreService.get.mockResolvedValue('encrypted-data');

      const result = await bookmarkHelperService.getCachedBookmarks();

      expect(result).toEqual([]);
      expect(mockLogService.logWarning).toHaveBeenCalledWith('Bookmark decryption not implemented in V3 service');
    });
  });

  describe('updateCachedBookmarks()', () => {
    it('should update cached bookmarks', async () => {
      const bookmarks = [{ id: 1, title: 'Test' }];
      const encryptedBookmarks = 'encrypted-data';

      await bookmarkHelperService.updateCachedBookmarks(bookmarks, encryptedBookmarks);

      expect(bookmarkHelperService['cachedBookmarks_plain']).toBe(bookmarks);
      expect(bookmarkHelperService['cachedBookmarks_encrypted']).toBe(encryptedBookmarks);
      expect(mockStoreService.set).toHaveBeenCalledWith(StoreKey.Bookmarks, encryptedBookmarks);
      expect(mockLogService.logInfo).toHaveBeenCalledWith('Updated cached bookmarks');
    });

    it('should update cache without storing when no encrypted bookmarks', async () => {
      const bookmarks = [{ id: 1, title: 'Test' }];

      await bookmarkHelperService.updateCachedBookmarks(bookmarks);

      expect(bookmarkHelperService['cachedBookmarks_plain']).toBe(bookmarks);
      expect(mockStoreService.set).not.toHaveBeenCalled();
    });

    it('should handle update errors', async () => {
      const error = new Error('Update error');
      mockStoreService.set.mockRejectedValue(error);
      const bookmarks = [{ id: 1, title: 'Test' }];

      await expect(bookmarkHelperService.updateCachedBookmarks(bookmarks, 'encrypted')).rejects.toThrow('Update error');
      expect(mockLogService.logError).toHaveBeenCalledWith(error, 'Failed to update cached bookmarks');
    });
  });

  describe('getKeywordsFromBookmark()', () => {
    it('should extract keywords from bookmark', () => {
      const bookmark: Bookmark = {
        title: 'Test Bookmark Title',
        description: 'A great bookmark description',
        tags: ['tag1', 'tag2'],
        url: 'https://example.com/path'
      };

      const result = bookmarkHelperService.getKeywordsFromBookmark(bookmark);

      // Should call utility service methods
      expect(mockUtilityService.splitTextIntoWords).toHaveBeenCalledWith('Test Bookmark Title', 'en');
      expect(mockUtilityService.splitTextIntoWords).toHaveBeenCalledWith('A great bookmark description', 'en');
      expect(mockUtilityService.splitTextIntoWords).toHaveBeenCalledWith('tag1 tag2', 'en');
      expect(mockUtilityService.sortWords).toHaveBeenCalled();
    });

    it('should extract keywords for tags only search', () => {
      const bookmark: Bookmark = {
        title: 'Test Bookmark',
        tags: ['important', 'work']
      };

      bookmarkHelperService.getKeywordsFromBookmark(bookmark, 'en', true);

      // Should only extract from tags
      expect(mockUtilityService.splitTextIntoWords).toHaveBeenCalledWith('important work', 'en');
      expect(mockUtilityService.splitTextIntoWords).not.toHaveBeenCalledWith('Test Bookmark', 'en');
    });

    it('should include URL when requested', () => {
      const bookmark: Bookmark = {
        title: 'Test',
        url: 'https://example.com/test-page'
      };

      bookmarkHelperService.getKeywordsFromBookmark(bookmark, 'en', false, true);

      // Should process URL
      expect(mockUtilityService.splitTextIntoWords).toHaveBeenCalled();
    });

    it('should return empty array without utility service', () => {
      const serviceWithoutUtility = new BookmarkHelperServiceV3();
      const bookmark: Bookmark = { title: 'Test' };

      const result = serviceWithoutUtility.getKeywordsFromBookmark(bookmark);

      expect(result).toEqual([]);
    });
  });

  describe('newBookmark()', () => {
    it('should create new bookmark with URL', () => {
      const result = bookmarkHelperService.newBookmark('Test', 'https://example.com', 'Description', ['tag1']);

      expect(result).toMatchObject({
        id: expect.any(Number),
        title: 'Test',
        url: 'https://example.com',
        description: 'Description',
        tags: ['tag1']
      });
    });

    it('should create new folder without URL', () => {
      const result = bookmarkHelperService.newBookmark('Test Folder');

      expect(result).toMatchObject({
        id: expect.any(Number),
        title: 'Test Folder',
        children: []
      });
      expect(result).not.toHaveProperty('url');
    });

    it('should exclude empty description and tags', () => {
      const result = bookmarkHelperService.newBookmark('Test', 'https://example.com');

      expect(result).not.toHaveProperty('description');
      expect(result).not.toHaveProperty('tags');
    });
  });

  describe('getNewBookmarkId()', () => {
    it('should return next available ID', () => {
      const bookmarks = [
        { id: 1, title: 'Test 1' },
        { id: 3, title: 'Test 3' }
      ];

      const result = bookmarkHelperService.getNewBookmarkId(bookmarks);

      expect(result).toBe(4); // Should be highest ID + 1
    });

    it('should use taken IDs parameter', () => {
      const result = bookmarkHelperService.getNewBookmarkId([], [5, 10, 8]);

      expect(result).toBe(11); // Should be highest taken ID + 1
    });

    it('should handle empty bookmarks', () => {
      const result = bookmarkHelperService.getNewBookmarkId([]);

      expect(result).toBe(1); // Should start from 1 (0 is in default taken IDs)
    });
  });

  describe('searchBookmarks()', () => {
    it('should search bookmarks by keywords', async () => {
      const bookmarks = [
        { id: 1, title: 'JavaScript Tutorial', url: 'https://js.com' },
        { id: 2, title: 'Python Guide', url: 'https://python.com' },
        { id: 3, title: 'Folder', children: [] }
      ];
      jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockResolvedValue(bookmarks);

      const query: BookmarkSearchQuery = {
        keywords: 'javascript tutorial'
      };

      const result = await bookmarkHelperService.searchBookmarks(query);

      // Should only return bookmarks, not folders
      expect(result.length).toBeGreaterThan(0);
      expect(result.every(b => bookmarkHelperService.getBookmarkType(b) === BookmarkType.Bookmark)).toBe(true);
    });

    it('should return empty array when no bookmarks', async () => {
      jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockResolvedValue(undefined);

      const query: BookmarkSearchQuery = { keywords: 'test' };
      const result = await bookmarkHelperService.searchBookmarks(query);

      expect(result).toEqual([]);
    });

    it('should return empty array when no keywords', async () => {
      const bookmarks = [{ id: 1, title: 'Test', url: 'https://example.com' }];
      jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockResolvedValue(bookmarks);

      const query: BookmarkSearchQuery = { keywords: '' };
      const result = await bookmarkHelperService.searchBookmarks(query);

      expect(result).toEqual([]);
    });

    it('should limit results based on maxResults', async () => {
      const bookmarks = Array.from({ length: 100 }, (_, i) => ({
        id: i + 1,
        title: `Bookmark ${i + 1}`,
        url: `https://example${i + 1}.com`
      }));
      jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockResolvedValue(bookmarks);

      const query: BookmarkSearchQuery = {
        keywords: 'bookmark',
        maxResults: 10
      };

      const result = await bookmarkHelperService.searchBookmarks(query);

      expect(result).toHaveLength(10);
    });
  });

  describe('getContainer()', () => {
    it('should find existing container', () => {
      const bookmarks = [
        { title: BookmarkContainer.Menu, children: [] }
      ];

      const result = bookmarkHelperService.getContainer(BookmarkContainer.Menu, bookmarks);

      expect(result).toBe(bookmarks[0]);
    });

    it('should create container when not present and requested', () => {
      const bookmarks: Bookmark[] = [];

      const result = bookmarkHelperService.getContainer(BookmarkContainer.Menu, bookmarks, true);

      expect(result).toBeDefined();
      expect(result?.title).toBe(BookmarkContainer.Menu);
      expect(bookmarks).toHaveLength(1);
    });

    it('should return undefined when container not found and not creating', () => {
      const bookmarks: Bookmark[] = [];

      const result = bookmarkHelperService.getContainer(BookmarkContainer.Menu, bookmarks, false);

      expect(result).toBeUndefined();
      expect(bookmarks).toHaveLength(0);
    });
  });

  describe('Utility Methods', () => {
    describe('clearCache()', () => {
      it('should clear bookmark cache', () => {
        bookmarkHelperService['cachedBookmarks_encrypted'] = 'encrypted';
        bookmarkHelperService['cachedBookmarks_plain'] = [{ id: 1, title: 'Test' }];

        bookmarkHelperService.clearCache();

        expect(bookmarkHelperService['cachedBookmarks_encrypted']).toBeUndefined();
        expect(bookmarkHelperService['cachedBookmarks_plain']).toBeUndefined();
      });
    });

    describe('getBookmarkCount()', () => {
      it('should count only bookmarks, not folders', async () => {
        const bookmarks = [
          { id: 1, title: 'Bookmark 1', url: 'https://example1.com' },
          { id: 2, title: 'Folder', children: [] },
          { id: 3, title: 'Bookmark 2', url: 'https://example2.com' }
        ];
        jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockResolvedValue(bookmarks);

        const count = await bookmarkHelperService.getBookmarkCount();

        expect(count).toBe(2); // Only bookmarks, not folder
      });

      it('should return 0 when no bookmarks', async () => {
        jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockResolvedValue(undefined);

        const count = await bookmarkHelperService.getBookmarkCount();

        expect(count).toBe(0);
      });
    });

    describe('bookmarkExistsByUrl()', () => {
      it('should return true when bookmark exists', async () => {
        const bookmarks = [
          { id: 1, title: 'Test', url: 'https://example.com' }
        ];
        jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockResolvedValue(bookmarks);

        const exists = await bookmarkHelperService.bookmarkExistsByUrl('https://example.com');

        expect(exists).toBe(true);
      });

      it('should return false when bookmark does not exist', async () => {
        const bookmarks = [
          { id: 1, title: 'Test', url: 'https://example.com' }
        ];
        jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockResolvedValue(bookmarks);

        const exists = await bookmarkHelperService.bookmarkExistsByUrl('https://other.com');

        expect(exists).toBe(false);
      });

      it('should return false when no URL provided', async () => {
        const bookmarks = [{ id: 1, title: 'Test', url: 'https://example.com' }];
        jest.spyOn(bookmarkHelperService, 'getCachedBookmarks').mockResolvedValue(bookmarks);

        const exists = await bookmarkHelperService.bookmarkExistsByUrl('');

        expect(exists).toBe(false);
      });
    });
  });

  describe('extractBookmarkMetadata()', () => {
    it('should extract metadata from bookmark', () => {
      const bookmark: Bookmark = {
        title: 'Test Bookmark',
        url: 'https://example.com',
        description: 'A test bookmark',
        tags: ['test']
      };

      const result = bookmarkHelperService.extractBookmarkMetadata(bookmark);

      expect(result).toEqual({
        title: 'Test Bookmark',
        url: 'https://example.com',
        description: 'A test bookmark',
        tags: ['test']
      });
    });

    it('should handle separator bookmark', () => {
      const separator: Bookmark = {
        title: '',
        url: Globals.Bookmarks.SeparatorUrl
      };

      const result = bookmarkHelperService.extractBookmarkMetadata(separator);

      expect(result.url).toBe(Globals.Bookmarks.SeparatorUrl);
    });

    it('should remove undefined properties', () => {
      const bookmark: Bookmark = {
        title: 'Test',
        url: undefined,
        description: undefined
      };

      const result = bookmarkHelperService.extractBookmarkMetadata(bookmark);

      expect(result).toEqual({
        title: 'Test'
      });
      expect(result).not.toHaveProperty('url');
      expect(result).not.toHaveProperty('description');
    });
  });
});