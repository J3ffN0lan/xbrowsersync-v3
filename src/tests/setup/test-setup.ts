/**
 * Jest test setup and global mocks for xBrowserSync V3 testing
 */

// Mock webextension-polyfill
const mockBrowser = {
  storage: {
    local: {
      get: jest.fn(),
      set: jest.fn(),
      remove: jest.fn(),
      clear: jest.fn(),
      getBytesInUse: jest.fn(),
      QUOTA_BYTES: 10485760
    },
    sync: {
      get: jest.fn(),
      set: jest.fn(),
      remove: jest.fn(),
      clear: jest.fn()
    }
  },
  runtime: {
    getManifest: jest.fn(() => ({
      version: '1.6.0',
      version_name: '1.6.0'
    })),
    onInstalled: {
      addListener: jest.fn()
    },
    onStartup: {
      addListener: jest.fn()
    },
    onMessage: {
      addListener: jest.fn()
    },
    sendMessage: jest.fn()
  },
  action: {
    setIcon: jest.fn(),
    setTitle: jest.fn(),
    getTitle: jest.fn()
  },
  tabs: {
    query: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    executeScript: jest.fn()
  },
  scripting: {
    executeScript: jest.fn()
  },
  bookmarks: {
    getTree: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn()
  },
  notifications: {
    create: jest.fn(),
    clear: jest.fn(),
    onClicked: {
      addListener: jest.fn(),
      removeListener: jest.fn()
    },
    onClosed: {
      addListener: jest.fn(),
      removeListener: jest.fn()
    }
  },
  alarms: {
    create: jest.fn(),
    clear: jest.fn(),
    onAlarm: {
      addListener: jest.fn()
    }
  },
  downloads: {
    download: jest.fn(),
    onChanged: {
      addListener: jest.fn(),
      removeListener: jest.fn()
    }
  },
  permissions: {
    contains: jest.fn()
  },
  i18n: {
    getUILanguage: jest.fn(() => 'en'),
    getMessage: jest.fn((key) => key)
  }
};

// Set up global mocks
global.browser = mockBrowser;
global.chrome = mockBrowser; // Some code might use chrome directly

// Mock fetch for network requests
global.fetch = jest.fn(() =>
  Promise.resolve({
    ok: true,
    json: () => Promise.resolve({})
  })
) as jest.Mock;

// Mock crypto for UUID generation
Object.defineProperty(global, 'crypto', {
  value: {
    getRandomValues: jest.fn((arr) => {
      for (let i = 0; i < arr.length; i++) {
        arr[i] = Math.floor(Math.random() * 256);
      }
      return arr;
    })
  }
});

// Mock navigator
Object.defineProperty(global, 'navigator', {
  value: {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
  }
});

// Mock console methods for cleaner test output
const originalConsole = global.console;
global.console = {
  ...originalConsole,
  log: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn()
};

// Mock setTimeout and setInterval
global.setTimeout = jest.fn((fn, delay) => {
  if (typeof fn === 'function') {
    return setTimeout(fn, 0); // Execute immediately in tests
  }
  return 1;
}) as any;

global.setInterval = jest.fn((fn, delay) => {
  if (typeof fn === 'function') {
    return setInterval(fn, 0); // Execute immediately in tests
  }
  return 1;
}) as any;

// Test utilities
export const createMockStorage = () => {
  const storage = new Map<string, any>();
  
  return {
    get: jest.fn((keys) => {
      if (typeof keys === 'string') {
        return Promise.resolve({ [keys]: storage.get(keys) });
      }
      if (Array.isArray(keys)) {
        const result: any = {};
        keys.forEach(key => {
          result[key] = storage.get(key);
        });
        return Promise.resolve(result);
      }
      // Get all
      const result: any = {};
      storage.forEach((value, key) => {
        result[key] = value;
      });
      return Promise.resolve(result);
    }),
    set: jest.fn((items) => {
      Object.entries(items).forEach(([key, value]) => {
        storage.set(key, value);
      });
      return Promise.resolve();
    }),
    remove: jest.fn((keys) => {
      const keysArray = Array.isArray(keys) ? keys : [keys];
      keysArray.forEach(key => storage.delete(key));
      return Promise.resolve();
    }),
    clear: jest.fn(() => {
      storage.clear();
      return Promise.resolve();
    }),
    getBytesInUse: jest.fn(() => Promise.resolve(1024)),
    // Internal method for tests
    _getStorage: () => storage
  };
};

// Reset all mocks before each test
beforeEach(() => {
  jest.clearAllMocks();
  
  // Reset browser mock to default state
  mockBrowser.storage.local = createMockStorage();
  mockBrowser.runtime.getManifest.mockReturnValue({
    version: '1.6.0',
    version_name: '1.6.0'
  });
  
  // Reset fetch mock
  (global.fetch as jest.Mock).mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({})
  });
});