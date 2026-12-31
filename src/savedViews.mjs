export const VIEW_STORAGE = 'awsome.topology.views.v1';
export const MAX_VIEWS = 40;
export const MAX_VIEW_NAME = 60;
export const MAX_VIEW_QUERY = 1000;

export function toggleChoice(current, choice) {
  return current.includes(choice) ? current.filter(item => item !== choice) : [...current, choice];
}

// Only persist the user's explicit reusable filters. Never include pins,
// resource objects, graph IDs or a scan's account metadata implicitly.
export function filterView(name, { query, selectedTypes, selectedRegions }) {
  const choices = list => Array.isArray(list) && list.length <= 100 &&
    list.every(item => typeof item === 'string' && item.trim() && item.length <= 128);
  if (typeof name !== 'string' || !name.trim() || name.trim().length > MAX_VIEW_NAME) return null;
  if (typeof query !== 'string' || query.length > MAX_VIEW_QUERY || !choices(selectedTypes) || !choices(selectedRegions)) return null;
  if (!query.trim() && !selectedTypes.length && !selectedRegions.length) return null;
  return {
    name: name.trim(), query: query.trim(),
    selectedTypes: [...new Set(selectedTypes)], selectedRegions: [...new Set(selectedRegions)]
  };
}

export function loadViews(browser = globalThis) {
  try {
    const raw = browser.localStorage.getItem(VIEW_STORAGE);
    if (raw === null) return { views: [] };
    const entries = JSON.parse(raw);
    if (Array.isArray(entries) && entries.length <= MAX_VIEWS) {
      const views = entries.map(item => item && filterView(item.name, item));
      const names = new Set(views.map(item => item?.name?.toLowerCase()));
      if (views.every(Boolean) && names.size === views.length) return { views };
    }
  } catch {
    // Preserve unavailable or unrecognized storage for recovery.
  }
  return { views: [], error: 'Saved views could not be read. You can still apply filters.' };
}

export function persistViews(views, browser = globalThis) {
  try {
    browser.localStorage.setItem(VIEW_STORAGE, JSON.stringify(views));
    return null;
  } catch {
    return 'Could not save views on this device. Check your local storage and try again.';
  }
}
