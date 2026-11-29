export type Mode = 'light' | 'dark';

export function currentMode(): Mode {
  return document.documentElement.getAttribute('data-mode') === 'dark' ? 'dark' : 'light';
}

export function setMode(mode: Mode) {
  document.documentElement.setAttribute('data-mode', mode);
  try {
    localStorage.setItem('sorot-mode', mode);
  } catch {
    /* private mode: the choice lasts for this visit */
  }
}
