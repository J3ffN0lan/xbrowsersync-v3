/**
 * Manifest V3 UtilityService Implementation
 * Angular-free utility service providing common functionality
 */

import { compare } from 'compare-versions';
import { IUtilityService, IStoreService, ILogService } from '../interfaces/service-interfaces';
import { StoreKey } from '../store/store.enum';
import { ApiSyncInfo } from '../api/api.interface';
import { BrowserName, PlatformType } from '../global-shared.enum';
import { Url } from '../global-shared.interface';
import Globals from '../global-shared.constants';

export class UtilityServiceV3 implements IUtilityService {
  private storeService: IStoreService | null = null;
  private logService: ILogService | null = null;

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

  // Browser detection methods
  getBrowserName(): string {
    const userAgent = navigator.userAgent;
    
    // Check for Brave browser
    if (this.isBraveBrowser()) {
      return BrowserName.Brave;
    }
    
    // Check for Edge
    if (userAgent.includes('Edg/')) {
      return BrowserName.Edge;
    }
    
    // Default to Chrome for Chromium-based browsers
    return BrowserName.Chrome;
  }

  private isBraveBrowser(): boolean {
    // In service worker context, we need to check for Brave differently
    return 'brave' in navigator || 
           navigator.userAgent.includes('Brave') ||
           // Brave specific user agent patterns
           (navigator.userAgent.includes('Chrome') && !navigator.userAgent.includes('Google'));
  }

  // Version handling methods
  getSemVerAlignedVersion(version: string): string {
    // Remove 'v' prefix and align to semantic versioning
    const cleaned = version.replace(/^[vV]?(\d+\.\d+\.\d+)(\.\d+|-\w+\.\d+)?$/, '$1');
    const parts = cleaned.split('.');
    
    // Ensure we have at least 3 parts
    while (parts.length < 3) {
      parts.push('0');
    }
    
    return parts.slice(0, 3).join('.');
  }

  compareVersions(firstVersion: string, secondVersion: string, operator: string, includeBeta = false): boolean {
    const regex = includeBeta
      ? /^[vV]?(\d+\.\d+\.\d+(-\w+\.\d+)?)(\.\d+)?$/
      : /^[vV]?(\d+\.\d+\.\d+)(\.\d+|-\w+\.\d+)?$/;
    
    const v1 = firstVersion?.replace(regex, '$1') || '0.0.0';
    const v2 = secondVersion?.replace(regex, '$1') || '0.0.0';
    
    return compare(v1, v2, operator as any);
  }

  async checkForNewVersion(currentVersion: string): Promise<string | null> {
    try {
      // Fetch latest release info from GitHub API
      const response = await fetch(Globals.ReleaseLatestUrl);
      
      if (!response.ok) {
        await this.logService?.logInfo('Couldn\'t check for new version - API request failed');
        return null;
      }

      const data = await response.json();
      const latestVersion = this.getSemVerAlignedVersion(data?.tag_name || '');
      
      if (!this.compareVersions(latestVersion, currentVersion, '>', true)) {
        return null;
      }

      await this.logService?.logInfo(`${latestVersion} update available`);
      return latestVersion;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to check for new version');
      return null;
    }
  }

  // ID generation methods
  getUniqueishId(): string {
    // Use crypto.getRandomValues for better randomness in service worker
    return crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
  }

  uuidv4(): string {
    return `${1e7}-${1e3}-${4e3}-${8e3}-${1e11}`.replace(/[018]/g, (c) => {
      const num = parseInt(c, 10);
      return (num ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (num / 4)))).toString(16);
    });
  }

  async getInstallationId(): Promise<string> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    try {
      let installationId = await this.storeService.get<string>(StoreKey.InstallationId);
      
      if (!installationId) {
        installationId = this.uuidv4();
        await this.storeService.set(StoreKey.InstallationId, installationId);
      }
      
      return installationId;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to get installation ID');
      throw error;
    }
  }

  // Sync-related methods
  async isSyncEnabled(): Promise<boolean> {
    if (!this.storeService) {
      return false;
    }

    try {
      return await this.storeService.get<boolean>(StoreKey.SyncEnabled) || false;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to check if sync is enabled');
      return false;
    }
  }

  async checkSyncCredentialsExist(): Promise<ApiSyncInfo> {
    if (!this.storeService) {
      throw new Error('Store service not available');
    }

    const syncInfo = await this.storeService.get<ApiSyncInfo>(StoreKey.SyncInfo);
    
    if (!syncInfo?.id || !syncInfo?.password) {
      throw new Error('Incomplete sync information');
    }
    
    return syncInfo;
  }

  async getSyncVersion(): Promise<string | undefined> {
    if (!this.storeService) {
      return undefined;
    }

    try {
      const syncInfo = await this.storeService.get<ApiSyncInfo>(StoreKey.SyncInfo);
      return syncInfo?.version;
    } catch (error) {
      await this.logService?.logError(error as Error, 'Failed to get sync version');
      return undefined;
    }
  }

  // Validation methods
  syncIdIsValid(syncId: string): boolean {
    if (!syncId) {
      return false;
    }

    try {
      // Convert hex string to bytes
      const hexStringToBytes = (hexString: string): Uint8Array => {
        const bytes = new Uint8Array(hexString.length / 2);
        for (let i = 0; i !== bytes.length; i += 1) {
          bytes[i] = parseInt(hexString.substr(i * 2, 2), 16);
        }
        return bytes;
      };

      // Convert bytes to GUID string for validation
      const bytesToGuidString = (bytes: Uint8Array): string | undefined => {
        if (!bytes || bytes.length !== 16) {
          return '';
        }

        // Extract GUID components
        const a = (bytes[3] << 24) | (bytes[2] << 16) | (bytes[1] << 8) | bytes[0];
        const b = (bytes[5] << 8) | bytes[4];
        const c = (bytes[7] << 8) | bytes[6];
        const d = bytes[8];
        const e = bytes[9];
        const f = bytes[10];
        const g = bytes[11];
        const h = bytes[12];
        const i = bytes[13];
        const j = bytes[14];
        const k = bytes[15];

        // Convert to hex string format
        const toHex = (num: number): string => {
          return ('0' + num.toString(16)).slice(-2);
        };

        return [
          [a >>> 24, a >>> 16, a >>> 8, a].map(x => toHex(x & 0xff)).join(''),
          [b >>> 8, b].map(x => toHex(x & 0xff)).join(''),
          [c >>> 8, c].map(x => toHex(x & 0xff)).join(''),
          [d, e].map(toHex).join(''),
          [f, g, h, i, j, k].map(toHex).join('')
        ].join('-');
      };

      return !!bytesToGuidString(hexStringToBytes(syncId));
    } catch (error) {
      return false;
    }
  }

  // Text processing methods
  filterFalsyValues(values: string[]): string[] {
    return values.filter(x => x);
  }

  sortWords(words: string[]): string[] {
    return [...new Set(words)].sort();
  }

  splitTextIntoWords(text: string, locale = 'en'): string[] {
    if (!text) {
      return [];
    }

    // Convert to lowercase and remove quotes
    const processedText = text.toLowerCase().replace(/['"]/g, '');
    
    // Split on non-alphanumeric characters (simplified version without XRegExp)
    const words = processedText.split(/[^\w\d]/g);
    
    return this.filterFalsyValues(words);
  }

  getTagArrayFromText(tagText: string): string[] | undefined {
    if (!tagText) {
      return undefined;
    }

    // Split tags by comma or semicolon and filter by minimum length
    const tags = tagText.split(/[,;]/).filter(x => x.length > Globals.LookaheadMinChars);

    // Clean and sort tags
    const cleanedTags = this.sortWords(
      tags.filter(x => x?.trim()).map(x => x.trim())
    );
    
    return cleanedTags;
  }

  stringsAreEquivalent(str1 = '', str2 = '', locale = 'en'): boolean {
    return str1.localeCompare(str2, locale, { sensitivity: 'base' }) === 0;
  }

  stripTags(input: string): string {
    return input ? input.replace(/<(?:.|\n)*?>/gm, '') : input;
  }

  trimToNearestWord(text: string, limit: number): string {
    if (!text) {
      return '';
    }

    text = text.trim();

    if (limit >= text.length) {
      return text;
    }

    const trimmedText = `${text.substring(0, text.lastIndexOf(' ', limit))}\u2026`;
    return trimmedText;
  }

  // Date/time methods
  getDateTimeString(date: Date): string {
    if (!date) {
      return '';
    }

    const pad = (num: number): string => `0${num}`.slice(-2);
    
    return [
      date.getFullYear(),
      pad(date.getMonth() + 1),
      pad(date.getDate()),
      pad(date.getHours()),
      pad(date.getMinutes()),
      pad(date.getSeconds())
    ].join('');
  }

  // URL parsing methods
  parseUrl(url: string): Url {
    try {
      const parsedUrl = new URL(url);
      const searchObject: any = {};
      
      // Parse search parameters
      parsedUrl.searchParams.forEach((value, key) => {
        searchObject[key] = value;
      });

      return {
        protocol: parsedUrl.protocol,
        host: parsedUrl.host,
        hostname: parsedUrl.hostname,
        port: parsedUrl.port,
        pathname: parsedUrl.pathname,
        search: parsedUrl.search,
        searchObject,
        hash: parsedUrl.hash
      };
    } catch (error) {
      // Fallback for invalid URLs
      return {
        protocol: '',
        host: '',
        hostname: '',
        port: '',
        pathname: '',
        search: '',
        searchObject: {},
        hash: ''
      };
    }
  }

  // Platform detection methods
  isMobilePlatform(platformName: string): boolean {
    return platformName === PlatformType.Android;
  }

  // Event handling methods (adapted for service worker context)
  stopEventPropagation(event: Event): void {
    event?.preventDefault();
    event?.stopPropagation();
  }

  // Async iteration helper
  async asyncWhile<T = any>(
    data: T, 
    condition: (data: T) => Promise<boolean>, 
    action: (data: T) => Promise<T>
  ): Promise<T> {
    let currentData = data;
    
    while (await condition(currentData)) {
      currentData = await action(currentData);
    }
    
    return currentData;
  }

  // Input validation methods
  isTextInput(element: Element): boolean {
    return ['INPUT', 'TEXTAREA'].includes(element.nodeName);
  }
}