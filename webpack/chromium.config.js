const Path = require('path');
const WebExtConfig = require('./webext.config');

module.exports = (env, argv) => {
  const isManifestV3 = env && env.manifestVersion === 'v3';
  
  // Pass service worker target to base config for service worker builds
  const envWithTarget = isManifestV3 ? { ...env, target: 'service-worker' } : env;
  const webExtConfig = WebExtConfig(envWithTarget, argv);
  
  const entry = {
    ...webExtConfig.entry,
    app: './src/modules/webext/chromium/chromium-app/chromium-app.module.ts'
  };

  // Use service worker for V3, background page for V2
  if (isManifestV3) {
    entry['service-worker'] = {
      import: './src/modules/webext/service-worker/service-worker.ts',
      filename: 'service-worker.js'
    };
  } else {
    entry.background = './src/modules/webext/chromium/chromium-background/chromium-background.module.ts';
  }

  return {
    ...webExtConfig,
    entry,
    output: {
      ...webExtConfig.output,
      path: Path.resolve(__dirname, '../build/chromium/assets')
    }
  };
};
