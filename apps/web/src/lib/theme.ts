export type Mode = 'light' | 'dark';

export function currentMode(): Mode {
  return document.documentElement.getAttribute('data-mode') === 'dark' ? 'dark' : 'light';
}

export function setMode(mode: Mode) {
  document.documentElement.setAttribute('data-mode', mode);
  syncThemeColor(mode);
  try {
    localStorage.setItem('hostroll-mode', mode);
  } catch {
    /* private mode: the choice lasts for this visit */
  }
}

/** Keep the browser bar in step with the chosen mode. */
export function syncThemeColor(mode: Mode) {
  const color = mode === 'dark' ? '#111316' : '#FFFFFF';
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', color));
}
