const { spawnSync } = require('node:child_process');

const result = spawnSync('cargo', [
  'build', '--manifest-path', 'native/Cargo.toml', '--locked', ...process.argv.slice(2)
], {
  stdio: 'inherit',
  env: { ...process.env, CARGO_BUILD_JOBS: '1', CARGO_TARGET_DIR: 'src-tauri/target' }
});

if (result.error) {
  console.error(`Could not run Cargo: ${result.error.message}. Install Rust and Cargo and ensure they are on PATH.`);
}
process.exit(result.status ?? 1);
