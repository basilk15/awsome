const path = require('node:path');

function companionPath({ platform, appDir, packaged = false, resourcesPath }) {
  const executable = platform === 'win32' ? 'awsome-native.exe' : 'awsome-native';
  return packaged
    ? path.join(resourcesPath, 'bin', executable)
    : path.join(appDir, 'src-tauri', 'target', 'debug', executable);
}

module.exports = { companionPath };
