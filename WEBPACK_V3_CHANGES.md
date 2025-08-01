# xBrowserSync Manifest V3 Webpack Configuration Changes

## Overview
This document summarizes the webpack build system changes made to support Chrome Extension Manifest V3 alongside the existing Manifest V2 builds.

## Key Changes Made

### 1. Base Configuration Updates (`webpack/base.config.js`)
- Added `isServiceWorker` detection from environment variables
- Disabled code splitting for service workers (V3 requirement)
- Service workers must be single-file bundles, so `splitChunks: false` when `env.target === 'service-worker'`

### 2. WebExt Configuration Updates (`webpack/webext.config.js`)
- Added `isManifestV3` detection from `env.manifestVersion === 'v3'`
- Conditional manifest file selection:
  - V2: Uses `./res/webext/manifest.json`
  - V3: Uses `./res/webext/manifest-v3.json`
- Conditional background.html copying (only for V2 builds)
- Both manifests get version injection from package.json

### 3. Chromium Configuration Updates (`webpack/chromium.config.js`)
- Added conditional entry point configuration:
  - **V2 builds**: Uses `background` entry pointing to `chromium-background.module.ts`
  - **V3 builds**: Uses `service-worker` entry pointing to `service-worker.ts`
- Service worker entry configured with explicit filename: `service-worker.js`
- Passes `target: 'service-worker'` to base config for V3 builds

### 4. Package.json Script Updates
Added new npm scripts for V3 builds:
```json
"webpack:chromium:v3": "webpack --config ./webpack/chromium.config.js --env manifestVersion=v3",
"build:chromium:v3": "npm run --silent lint:fix && echo Building platform CHROMIUM V3 to ./build/chromium... && rimraf ./build/chromium && npm run --silent webpack:chromium:v3",
"build:chromium:v3:dev": "npm run --silent build:chromium:v3 -- -- --mode=development",
"watch:chromium:v3": "npm run --silent build:chromium:v3:dev -- --watch",
"package:chromium:v3": "npm run --silent build:chromium:v3 && echo Packaging platform CHROMIUM V3... && node ./scripts/update-build-number.js chromium && node ./scripts/create-zip-package.js chromium"
```

## Build Process Flow

### Manifest V2 Build (Existing)
1. `npm run build:chromium` → Uses default env (no manifestVersion)
2. `isManifestV3 = false` in all configs
3. Webpack loads `manifest.json` and copies `background.html`
4. Creates `background.js` from `chromium-background.module.ts`
5. Enables code splitting for optimization

### Manifest V3 Build (New)
1. `npm run build:chromium:v3` → Sets `env.manifestVersion = 'v3'`
2. `isManifestV3 = true` in all configs
3. Webpack loads `manifest-v3.json`, skips `background.html`
4. Creates `service-worker.js` from `service-worker.ts`
5. Disables code splitting (required for service workers)
6. Sets `env.target = 'service-worker'` for base config optimizations

## File Structure Changes

### Build Output Differences
```
build/chromium/assets/
├── app.js                    # Same for both
├── webpage-metadata-collecter.js  # Same for both
├── background.js            # V2 only
├── service-worker.js        # V3 only
└── manifest.json            # Different content based on version
```

### Manifest Files
- **V2**: `res/webext/manifest.json` → Uses `background.page`
- **V3**: `res/webext/manifest-v3.json` → Uses `background.service_worker`

## Usage Commands

### Development
```bash
# V2 development
npm run watch:chromium

# V3 development  
npm run watch:chromium:v3
```

### Production Builds
```bash
# V2 production
npm run build:chromium

# V3 production
npm run build:chromium:v3
```

### Packaging
```bash
# V2 package
npm run package:chromium

# V3 package
npm run package:chromium:v3
```

## Key Benefits

1. **Backward Compatibility**: V2 builds unchanged, existing workflows preserved
2. **Forward Compatibility**: V3 builds ready for Chrome's new requirements
3. **Selective Building**: Can build either version independently
4. **Development Workflow**: Watch mode available for both versions
5. **Service Worker Optimization**: Proper single-file bundling for V3
6. **Manifest Selection**: Automatic manifest selection based on build type

## Testing

A verification script `verify-build-config.js` was created to test:
- File existence and accessibility
- Configuration logic correctness
- Manifest processing functionality
- Entry point validity
- Package.json script configuration

All tests pass, confirming the build system is ready for both V2 and V3 development.