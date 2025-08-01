/**
 * Manifest V3 BookmarkHelperService Implementation  
 * Angular-free bookmark manipulation and validation service
 */

import { IBookmarkHelperService, IStoreService, ILogService, IUtilityService } from '../interfaces/service-interfaces';
import { Bookmark, BookmarkMetadata, BookmarkSearchQuery } from '../bookmark/bookmark.interface';
import { BookmarkType, BookmarkContainer } from '../bookmark/bookmark.enum';
import { StoreKey } from '../store/store.enum';
import Globals from '../global-shared.constants';

export class BookmarkHelperServiceV3 implements IBookmarkHelperService {
  private storeService: IStoreService | null = null;
  private logService: ILogService | null = null;
  private utilityService: IUtilityService | null = null;

  // Cache for bookmarks
  private cachedBookmarks_encrypted: string | undefined;
  private cachedBookmarks_plain: Bookmark[] | undefined;

  constructor(
    storeService?: IStoreService,
    logService?: ILogService,
    utilityService?: IUtilityService
  ) {
    this.storeService = storeService || null;
    this.logService = logService || null;
    this.utilityService = utilityService || null;
  }

  // Service injection methods
  setStoreService(storeService: IStoreService): void {
    this.storeService = storeService;
  }

  setLogService(logService: ILogService): void {
    this.logService = logService;
  }

  setUtilityService(utilityService: IUtilityService): void {
    this.utilityService = utilityService;
  }

  // IBookmarkHelperService implementation
  async validateBookmarks(bookmarks: any[]): Promise<boolean> {
    if (!Array.isArray(bookmarks)) {
      await this.logService?.logWarning('Bookmarks validation failed: not an array');
      return false;
    }

    try {
      // Validate bookmark structure recursively
      const isValid = this.validateBookmarkStructure(bookmarks);
      
      if (isValid) {
        await this.logService?.logInfo('Bookmarks validation passed');
      } else {
        await this.logService?.logWarning('Bookmarks validation failed: invalid structure');
      }

      return isValid;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Error during bookmark validation');
      return false;
    }
  }

  async cleanupBookmarks(bookmarks: any[]): Promise<any[]> {
    if (!Array.isArray(bookmarks)) {
      return [];
    }

    try {
      const cleanedBookmarks = this.cleanAllBookmarks(bookmarks);
      await this.logService?.logInfo(`Cleaned ${bookmarks.length} bookmarks`);
      return cleanedBookmarks;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Error during bookmark cleanup');
      return bookmarks; // Return original bookmarks if cleanup fails
    }
  }

  async getBookmarksForExport(): Promise<any[]> {
    try {
      const bookmarks = await this.getCachedBookmarks();
      if (!bookmarks) {
        return [];
      }

      // Clean bookmarks for export
      const cleanedBookmarks = this.cleanAllBookmarks(bookmarks);
      await this.logService?.logInfo(`Prepared ${cleanedBookmarks.length} bookmarks for export`);
      
      return cleanedBookmarks;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to get bookmarks for export');
      return [];
    }
  }

  // Core bookmark manipulation methods

  // Clean all bookmarks recursively
  cleanAllBookmarks(bookmarks: Bookmark[]): Bookmark[] {
    return bookmarks.map((bookmark) => {
      const cleanedBookmark = this.cleanBookmark(bookmark);
      if (Array.isArray(cleanedBookmark.children)) {
        cleanedBookmark.children = this.cleanAllBookmarks(cleanedBookmark.children);
      }
      return cleanedBookmark;
    });
  }

  // Clean individual bookmark
  cleanBookmark(bookmark: Bookmark): Bookmark {
    const validKeys = ['children', 'description', 'id', 'tags', 'title', 'url'];

    // Remove invalid and empty properties (except for children array)
    const cleanedBookmark: Bookmark = {};
    Object.keys(bookmark).forEach((key) => {
      const keyValue = bookmark[key];

      // Remove invalid keys
      if (!validKeys.includes(key)) {
        return;
      }

      // Remove undefined keys
      if (keyValue === undefined) {
        return;
      }

      // Remove empty description
      if (key === 'description' && (keyValue ?? '').trim() === '') {
        return;
      }

      // Remove empty tags
      if (key === 'tags' && Array.isArray(keyValue) && keyValue.length === 0) {
        return;
      }

      // Copy key value to clean bookmark
      cleanedBookmark[key] = keyValue;
    });

    return cleanedBookmark;
  }

  // Iterate through all bookmarks with optional condition
  eachBookmark<T = Bookmark>(
    iteratee: (bookmark: T) => void,
    bookmarks: T[] = [],
    untilCondition?: () => boolean
  ): void {
    // Run the iteratee function for every bookmark until the condition is met
    const iterateBookmarks = (bookmarksToIterate: T[]): void => {
      for (let i = 0; i < bookmarksToIterate.length; i += 1) {
        if (untilCondition?.() === true) {
          break;
        }
        iteratee(bookmarksToIterate[i]);
        if ((bookmarksToIterate[i] as any).children?.length) {
          iterateBookmarks((bookmarksToIterate[i] as any).children);
        }
      }
    };
    iterateBookmarks(bookmarks);
  }

  // Extract metadata from bookmark
  extractBookmarkMetadata(bookmark: Bookmark): BookmarkMetadata {
    const metadata: BookmarkMetadata = {
      description: bookmark.description,
      tags: bookmark.tags,
      title: bookmark.title,
      url: bookmark.url
    };

    // Check if separator
    if (this.getBookmarkType(bookmark) === BookmarkType.Separator) {
      metadata.url = Globals.Bookmarks.SeparatorUrl;
    }

    // Remove empty properties
    Object.keys(metadata).forEach((key) => {
      if (metadata[key] === undefined) {
        delete metadata[key];
      }
    });

    return metadata;
  }

  // Find bookmark by ID
  findBookmarkById(
    id: number | string,
    bookmarks: Bookmark[] = []
  ): Bookmark | undefined {
    if (id === undefined) {
      return;
    }

    // Recursively iterate through all bookmarks until id match is found
    let bookmark: Bookmark | undefined;
    const index = bookmarks.findIndex((x: Bookmark) => x.id === id);
    
    if (index === -1) {
      bookmarks.forEach((x) => {
        if (!bookmark) {
          bookmark = this.findBookmarkById(id, x.children);
        }
      });
    } else {
      bookmark = bookmarks[index];
    }

    return bookmark;
  }

  // Get bookmark by ID from cached bookmarks
  async getBookmarkById(id: number): Promise<Bookmark | undefined> {
    const bookmarks = await this.getCachedBookmarks();
    if (!bookmarks) {
      return undefined;
    }

    let targetBookmark: Bookmark | undefined;
    this.eachBookmark(
      (bookmark) => {
        if (bookmark.id === id) {
          targetBookmark = bookmark;
        }
      },
      bookmarks,
      () => !!targetBookmark
    );
    return targetBookmark;
  }

  // Get title for display
  getBookmarkTitleForDisplay(bookmark: Bookmark): string | undefined {
    const bookmarkType = this.getBookmarkType(bookmark);

    // If normal bookmark, return title or if blank url to display
    if (bookmarkType === BookmarkType.Bookmark) {
      return bookmark.title ? bookmark.title : bookmark.url?.replace(/^https?:\/\//i, '');
    }

    if (bookmarkType === BookmarkType.Container) {
      let containerTitle: string;
      switch (bookmark.title) {
        case BookmarkContainer.Menu:
          containerTitle = 'Bookmarks Menu'; // Would use i18n in full implementation
          break;
        case BookmarkContainer.Other:
          containerTitle = 'Other Bookmarks';
          break;
        case BookmarkContainer.Toolbar:
          containerTitle = 'Bookmarks Toolbar';
          break;
        default:
          containerTitle = '';
      }
      return containerTitle;
    }

    // Otherwise bookmark is a folder, return title if not a container
    return bookmark.title;
  }

  // Get bookmark type
  getBookmarkType(bookmark: Bookmark): BookmarkType {
    // Check if container
    if (
      bookmark.title === BookmarkContainer.Menu ||
      bookmark.title === BookmarkContainer.Other ||
      bookmark.title === BookmarkContainer.Toolbar
    ) {
      return BookmarkType.Container;
    }

    // Check if folder
    if (Array.isArray(bookmark.children)) {
      return BookmarkType.Folder;
    }

    // Check if separator
    if (bookmark.url === Globals.Bookmarks.SeparatorUrl) {
      return BookmarkType.Separator;
    }

    return BookmarkType.Bookmark;
  }

  // Get cached bookmarks
  async getCachedBookmarks(): Promise<Bookmark[] | undefined> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      // Get cached encrypted bookmarks from store
      const encryptedBookmarksFromStore = await this.storeService.get<string>(StoreKey.Bookmarks);

      // Return unencrypted cached bookmarks from memory if encrypted bookmarks
      // in storage match cached encrypted bookmarks in memory
      if (
        encryptedBookmarksFromStore !== undefined &&
        this.cachedBookmarks_encrypted !== undefined &&
        this.cachedBookmarks_plain !== undefined &&
        encryptedBookmarksFromStore === this.cachedBookmarks_encrypted
      ) {
        // Return a copy so as not to affect cached bookmarks in memory
        return JSON.parse(JSON.stringify(this.cachedBookmarks_plain));
      }

      // If no encrypted bookmarks in store, return empty array
      if (!encryptedBookmarksFromStore) {
        return [];
      }

      // In full implementation, this would decrypt the bookmarks
      // For now, we'll assume they're already decrypted or return empty array
      await this.logService?.logWarning('Bookmark decryption not implemented in V3 service');
      return [];

    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to get cached bookmarks');
      return [];
    }
  }

  // Update cached bookmarks
  async updateCachedBookmarks(bookmarks: Bookmark[], encryptedBookmarks?: string): Promise<void> {
    try {
      this.cachedBookmarks_plain = bookmarks;
      this.cachedBookmarks_encrypted = encryptedBookmarks;

      if (this.storeService && encryptedBookmarks) {
        await this.storeService.set(StoreKey.Bookmarks, encryptedBookmarks);
      }

      await this.logService?.logInfo('Updated cached bookmarks');
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to update cached bookmarks');
      throw error;
    }
  }

  // Get container by name
  getContainer(containerName: string, bookmarks: Bookmark[], createIfNotPresent = false): Bookmark | undefined {
    // If container does not exist, create it if specified
    let container = bookmarks.find((x) => x.title === containerName);
    if (!container && createIfNotPresent) {
      container = this.newBookmark(containerName, undefined, undefined, undefined, bookmarks);
      bookmarks.push(container);
    }
    return container;
  }

  // Get container by bookmark ID
  getContainerByBookmarkId(id: number, bookmarks: Bookmark[]): Bookmark | undefined {
    // Check if the id corresponds to a container
    const bookmark = this.findBookmarkById(id, bookmarks);
    if (bookmark && this.getBookmarkType(bookmark) === BookmarkType.Container) {
      return bookmark;
    }

    // Search through the child bookmarks of each container to find the bookmark
    let container: Bookmark | undefined;
    bookmarks.forEach((x) => {
      this.eachBookmark(
        (child) => {
          if (child.id === id) {
            container = x;
          }
        },
        x.children,
        () => !!container
      );
    });
    return container;
  }

  // Get keywords from bookmark for search
  getKeywordsFromBookmark(bookmark: Bookmark, locale = 'en', tagsOnly = false, includeUrl = false): string[] {
    if (!this.utilityService) {
      return [];
    }

    let keywords: string[] = [];
    
    if (!tagsOnly) {
      // Add all words in title and description
      keywords = keywords.concat(this.utilityService.splitTextIntoWords(bookmark.title || '', locale));
      keywords = keywords.concat(this.utilityService.splitTextIntoWords(bookmark.description || '', locale));

      if (includeUrl && bookmark.url) {
        // Add url host
        try {
          const url = new URL(bookmark.url);
          const noProtocolUrl = bookmark.url.replace(new RegExp(`^${url.protocol}[/]*`), '');
          const relativeUrl = `${url.pathname}${url.search}${url.hash}`;
          if (relativeUrl !== '/') {
            keywords.push(noProtocolUrl.toLowerCase().replace(/\/$/, ''));
          } else {
            keywords.push(noProtocolUrl.substring(0, noProtocolUrl.indexOf(relativeUrl)).toLowerCase());
          }
        } catch {
          // Ignore invalid URLs
        }
      }
    }

    // Add tags
    if (bookmark.tags) {
      keywords = keywords.concat(this.utilityService.splitTextIntoWords(bookmark.tags.join(' '), locale));
    }

    // Remove words of two chars or less
    keywords = keywords.filter((item) => item.length > 2);

    // Sort keywords and return
    return this.utilityService.sortWords(keywords);
  }

  // Create new bookmark
  newBookmark(
    title?: string,
    url?: string,
    description?: string,
    tags?: string[],
    parentBookmarks?: Bookmark[]
  ): Bookmark {
    const bookmark: Bookmark = {
      id: this.getNewBookmarkId(parentBookmarks || []),
      title: title || ''
    };

    if (url) {
      bookmark.url = url;
    } else {
      // If no URL, assume it's a folder
      bookmark.children = [];
    }

    if (description) {
      bookmark.description = description;
    }

    if (tags && tags.length > 0) {
      bookmark.tags = tags;
    }

    return bookmark;
  }

  // Get new bookmark ID
  getNewBookmarkId(bookmarks: Bookmark[], takenIds: number[] = [0]): number {
    // Check existing bookmarks for highest id
    let highestId = Math.max(...takenIds);
    
    this.eachBookmark(
      (bookmark) => {
        if (typeof bookmark.id === 'number' && bookmark.id > highestId) {
          highestId = bookmark.id;
        }
      },
      bookmarks
    );

    return highestId + 1;
  }

  // Search bookmarks
  async searchBookmarks(query: BookmarkSearchQuery): Promise<Bookmark[]> {
    const bookmarks = await this.getCachedBookmarks();
    if (!bookmarks || !query.keywords) {
      return [];
    }

    const results: Bookmark[] = [];
    const searchKeywords = query.keywords.toLowerCase().split(' ').filter(k => k.length > 0);

    this.eachBookmark(
      (bookmark) => {
        // Skip folders and containers for search results
        if (this.getBookmarkType(bookmark) !== BookmarkType.Bookmark) {
          return;
        }

        const keywords = this.getKeywordsFromBookmark(bookmark, query.locale || 'en', false, true);
        const keywordString = keywords.join(' ').toLowerCase();

        // Check if all search keywords are found
        const matchesAllKeywords = searchKeywords.every(searchKeyword => {
          return keywordString.includes(searchKeyword);
        });

        if (matchesAllKeywords) {
          results.push(bookmark);
        }
      },
      bookmarks
    );

    // Limit results
    const maxResults = query.maxResults || 50;
    return results.slice(0, maxResults);
  }

  // Validate bookmark structure
  private validateBookmarkStructure(bookmarks: any[], depth = 0): boolean {
    // Prevent infinite recursion
    if (depth > 10) {
      return false;
    }

    for (const bookmark of bookmarks) {
      // Check required properties
      if (typeof bookmark !== 'object' || bookmark === null) {
        return false;
      }

      // Check for required fields
      if (typeof bookmark.title !== 'string') {
        return false;
      }

      // If it has children, validate them recursively
      if (bookmark.children) {
        if (!Array.isArray(bookmark.children)) {
          return false;
        }
        if (!this.validateBookmarkStructure(bookmark.children, depth + 1)) {
          return false;
        }
      }

      // If it has a URL, validate it
      if (bookmark.url && typeof bookmark.url !== 'string') {
        return false;
      }

      // If it has tags, validate them
      if (bookmark.tags && (!Array.isArray(bookmark.tags) || !bookmark.tags.every(tag => typeof tag === 'string'))) {
        return false;
      }

      // If it has description, validate it
      if (bookmark.description && typeof bookmark.description !== 'string') {
        return false;
      }
    }

    return true;
  }

  // Clear bookmark cache
  clearCache(): void {
    this.cachedBookmarks_encrypted = undefined;
    this.cachedBookmarks_plain = undefined;
  }

  // Get bookmark count
  async getBookmarkCount(): Promise<number> {
    const bookmarks = await this.getCachedBookmarks();
    if (!bookmarks) {
      return 0;
    }

    let count = 0;
    this.eachBookmark(
      (bookmark) => {
        if (this.getBookmarkType(bookmark) === BookmarkType.Bookmark) {
          count++;
        }
      },
      bookmarks
    );

    return count;
  }

  // Check if bookmark exists by URL
  async bookmarkExistsByUrl(url: string): Promise<boolean> {
    const bookmarks = await this.getCachedBookmarks();
    if (!bookmarks || !url) {
      return false;
    }

    let exists = false;
    this.eachBookmark(
      (bookmark) => {
        if (bookmark.url === url) {
          exists = true;
        }
      },
      bookmarks,
      () => exists
    );

    return exists;
  }
}