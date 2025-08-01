# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Building
- `npm run build:[platform]` - Build for specific platform (android, chromium, firefox)
- `npm run build:[platform]:dev` - Build in development mode
- `npm run watch:[platform]` - Watch mode for development

### Testing and Quality
- `npm test` - Run Jest tests with coverage
- `npm run lint` - Check for lint errors (ESLint + Stylelint)
- `npm run lint:fix` - Fix lint errors automatically

### Packaging
- `npm run package:[platform]` - Create production package in ./dist

### Platform-Specific Commands
Available platforms: `android`, `chromium`, `firefox`

## Architecture Overview

### Multi-Platform Structure
This is a cross-platform bookmark sync application built with:
- **TypeScript + AngularJS 1.x** with angular-ts-decorators for component-based architecture
- **Webpack** for building with platform-specific configs
- **SCSS** for styling with Bootstrap 5

### Key Modules
- `src/modules/app/` - Main application UI components and routing
- `src/modules/shared/` - Core services shared across platforms (sync, crypto, storage, API)
- `src/modules/webext/` - Web extension specific code (Chrome/Firefox)
- `src/modules/android/` - Android Cordova app specific code

### Platform Abstraction
Each platform implements platform-specific services:
- Bookmark management (browser APIs vs Android storage)
- Platform utilities (webext vs mobile)
- Storage mechanisms (chrome.storage vs IndexedDB vs Android)

### Core Services Architecture
- **SyncService** - Handles bookmark synchronization with xBrowserSync API
- **CryptoService** - Client-side encryption/decryption
- **BookmarkHelperService** - Bookmark manipulation and validation
- **SettingsService** - Application configuration management
- **StoreService** - Platform-agnostic storage abstraction
- **ApiXbrowsersyncService** - REST API communication

### Component Structure
- Uses angular-ts-decorators for TypeScript components
- Template/controller separation with `.component.ts`, `.component.html`, `.component.scss`
- Shared components in `app/shared/` for reusable UI elements

### Build System
- Webpack configs per platform in `webpack/` directory
- Base config with platform-specific extensions
- TypeScript compilation with ES2015 target
- SCSS compilation with Bootstrap integration