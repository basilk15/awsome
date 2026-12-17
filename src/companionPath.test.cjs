const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { companionPath } = require('../electron/companionPath.cjs');

test('locates the Windows development companion', () => {
  assert.equal(companionPath({ platform: 'win32', appDir: 'project' }), path.join('project', 'src-tauri', 'target', 'debug', 'awsome-native.exe'));
});

test('locates the Linux development and packaged companions', () => {
  assert.equal(companionPath({ platform: 'linux', appDir: 'project' }), path.join('project', 'src-tauri', 'target', 'debug', 'awsome-native'));
  assert.equal(companionPath({ platform: 'linux', packaged: true, resourcesPath: 'resources' }), path.join('resources', 'bin', 'awsome-native'));
});
