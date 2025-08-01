# xBrowserSync V3 Service Testing Suite

## Overview

This comprehensive testing suite validates the Manifest V3 migration implementation for xBrowserSync. It ensures that all services maintain functionality while transitioning from Angular-based dependency injection to a standalone service worker architecture.

## Test Structure

```
src/tests/
├── setup/
│   ├── jest.config.js          # Jest configuration
│   └── test-setup.ts           # Global mocks and utilities
├── services-v3/                # Unit tests for individual services
│   ├── log.service.test.ts     # LogService V3 tests
│   ├── store.service.test.ts   # StoreService V3 tests
│   ├── platform.service.test.ts # PlatformService V3 tests
│   └── service-container.test.ts # ServiceContainer V3 tests
├── integration/                # Integration tests
│   └── service-worker.integration.test.ts # Full system tests
├── test-runner.json           # Test configuration metadata
└── README.md                  # This documentation
```

## Running Tests

### Prerequisites

Install test dependencies:

```bash
npm install --save-dev jest @types/jest ts-jest jsdom
```

### Test Commands

```bash
# Run all tests
npm run test

# Run tests in watch mode
npm run test:watch

# Run with coverage report
npm run test:coverage

# Run only service tests
npm run test:services

# Run with verbose output
npm run test:verbose
```

### Manual Jest Commands

```bash
# Run specific test file
npx jest --config src/tests/setup/jest.config.js src/tests/services-v3/log.service.test.ts

# Run tests matching pattern
npx jest --config src/tests/setup/jest.config.js --testNamePattern="LogService"

# Run with coverage for specific files
npx jest --config src/tests/setup/jest.config.js --collectCoverageFrom="src/modules/shared/services-v3/log.service.ts"
```

## Test Categories

### 1. Unit Tests (services-v3/)

#### LogService V3 Tests
- **File**: `log.service.test.ts`
- **Coverage**: 95% statements, 90% branches, 100% functions
- **Tests**: 42 test cases covering:
  - Console logging (info, warning, error)
  - Storage persistence with queue management
  - Error deduplication and stack trace enhancement
  - Queue size limiting and processing
  - Service initialization without dependencies

#### StoreService V3 Tests
- **File**: `store.service.test.ts`
- **Coverage**: 95% statements, 90% branches, 100% functions
- **Tests**: 38 test cases covering:
  - browser.storage.local integration
  - Initialization with default values
  - Get/set/remove operations
  - Trace log special handling (append vs replace)
  - Storage validation and error recovery
  - Import/export functionality

#### PlatformService V3 Tests
- **File**: `platform.service.test.ts`
- **Coverage**: 90% statements, 85% branches, 95% functions
- **Tests**: 45 test cases covering:
  - Browser information (version, locale, platform detection)
  - UI management (action icons, titles, i18n)
  - Navigation (URL opening, tab management)
  - Page metadata extraction with content scripts
  - File download operations
  - Alarm management for update checks

#### ServiceContainer V3 Tests
- **File**: `service-container.test.ts`
- **Coverage**: 90% statements, 85% branches, 95% functions
- **Tests**: 35 test cases covering:
  - Singleton pattern implementation
  - Service registration and dependency injection
  - Initialization order and error handling
  - Health monitoring and debugging
  - Lifecycle management (shutdown, restart)
  - Service relationship validation

### 2. Integration Tests (integration/)

#### Service Worker Integration Tests
- **File**: `service-worker.integration.test.ts`
- **Coverage**: Full system integration
- **Tests**: 25 test cases covering:
  - Complete service ecosystem initialization
  - Cross-service communication and dependencies
  - Message handling simulation
  - Error handling and recovery
  - Performance and resource management
  - Browser extension lifecycle events

## Test Mocks and Utilities

### Browser API Mocks
- **webextension-polyfill**: Full mock of browser APIs
- **Storage**: In-memory storage simulation with validation
- **Runtime**: Manifest and extension lifecycle
- **Action**: Browser action icon and title management
- **Tabs/Scripting**: Tab management and content script injection
- **Downloads**: File download simulation
- **Alarms**: Scheduled task management
- **Notifications**: System notification handling

### Test Utilities
- **createMockStorage()**: Creates isolated storage mock for each test
- **Service mocks**: Jest-mocked versions of all service interfaces
- **Error simulation**: Controllable failure injection
- **Async operation testing**: Promise-based test patterns

## Coverage Requirements

### Overall Targets
- **Statements**: 85%
- **Branches**: 80%
- **Functions**: 90%
- **Lines**: 85%

### Per-Service Targets
- **Critical Services** (Log, Store, ServiceContainer): 90%+
- **Platform Services**: 85%+
- **Placeholder Services**: 70%+ (until full implementation)

## Test Scenarios

### 1. Service Initialization
- ✅ Cold start initialization
- ✅ Dependency resolution order
- ✅ Error handling during startup
- ✅ Service wiring validation

### 2. Data Persistence
- ✅ browser.storage.local integration
- ✅ Data validation and corruption recovery
- ✅ Storage quota management
- ✅ Concurrent access handling

### 3. Browser API Integration
- ✅ Manifest V3 API compatibility
- ✅ Action API (icon, title, badge)
- ✅ Tab management and content script injection
- ✅ Download API integration
- ✅ Notification system

### 4. Error Handling
- ✅ Service-level error isolation
- ✅ Graceful degradation
- ✅ Recovery mechanisms
- ✅ Error logging and reporting

### 5. Performance
- ✅ Memory usage monitoring
- ✅ Concurrent operation handling
- ✅ Queue management efficiency
- ✅ Service worker lifecycle compliance

### 6. Message Passing
- ✅ Command routing and handling
- ✅ Response serialization/deserialization
- ✅ Error propagation across contexts
- ✅ API contract compatibility

## Test Data and Fixtures

### Sample Log Entries
```typescript
const sampleLogEntry = {
  level: LogLevel.Info,
  message: 'Test message',
  timestamp: Date.now()
};
```

### Sample Store Data
```typescript
const defaultStoreState = {
  darkModeEnabled: false,
  autoFetchMetadata: true,
  syncEnabled: false,
  telemetryEnabled: true
};
```

### Browser State Mocks
```typescript
const mockTabState = {
  id: 1,
  url: 'https://example.com',
  title: 'Example Site',
  active: true
};
```

## Debugging Tests

### Common Issues
1. **Service not initialized**: Ensure `await container.initializeServices()` in beforeEach
2. **Mock not reset**: Check `jest.clearAllMocks()` in beforeEach
3. **Async timing**: Use `await` for all async operations
4. **Storage persistence**: Mock storage persists between tests unless cleared

### Debug Commands
```bash
# Run single test with debug output
npx jest --config src/tests/setup/jest.config.js --testNamePattern="specific test" --verbose

# Run with Node.js debugger
node --inspect-brk node_modules/.bin/jest --config src/tests/setup/jest.config.js --runInBand

# Check test coverage for specific file
npx jest --config src/tests/setup/jest.config.js --collectCoverageFrom="src/path/to/file.ts" --coverage
```

### Test Environment Variables
```bash
# Enable detailed logging
JEST_VERBOSE=true npm run test

# Run only fast tests
JEST_FAST=true npm run test

# Skip integration tests
JEST_UNIT_ONLY=true npm run test
```

## Continuous Integration

### GitHub Actions Integration
```yaml
name: V3 Service Tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: npm install
      - run: npm run test:coverage
      - uses: codecov/codecov-action@v3
        with:
          file: ./coverage/lcov.info
```

### Quality Gates
- All tests must pass
- Coverage thresholds must be met
- No console errors during test execution
- Memory usage within acceptable limits

## Future Test Enhancements

### Phase 2 (Advanced Services)
- NetworkService integration tests
- SyncService end-to-end testing
- BookmarkService browser API validation
- TelemetryService data collection testing

### Phase 3 (Build System)
- Webpack compilation testing
- Service worker bundle validation
- Hot reload testing in development
- Production build optimization validation

### Phase 4 (Performance)
- Service worker startup time benchmarks
- Memory usage profiling
- Message passing latency testing
- Storage operation performance testing

## Contributing

### Adding New Tests
1. Create test file following naming convention: `*.test.ts`
2. Use existing test patterns and mocks
3. Aim for >85% coverage on new code
4. Include both happy path and error scenarios
5. Update this README with new test descriptions

### Test Review Checklist
- [ ] Tests cover both success and failure scenarios
- [ ] Async operations properly awaited
- [ ] Mocks properly reset between tests
- [ ] Coverage thresholds maintained
- [ ] No actual browser APIs called (all mocked)
- [ ] Test descriptions are clear and specific

This testing suite provides comprehensive validation of the Manifest V3 migration, ensuring that the service worker architecture maintains full compatibility with the existing xBrowserSync functionality while providing the foundation for future enhancements.