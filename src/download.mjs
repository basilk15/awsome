// Give Chromium time to start the download before releasing the object URL.
export function downloadBlob(blob, filename, browser = globalThis) {
  const url = browser.URL.createObjectURL(blob);
  try {
    const link = browser.document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
  } finally {
    browser.setTimeout(() => browser.URL.revokeObjectURL(url), 1000);
  }
  return url;
}
