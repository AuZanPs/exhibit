export type Mode = 'light' | 'dark';

const KEY = 'exhibit-mode';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export function readStoredMode(): Mode | null {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

export function storeMode(mode: Mode) {
  try {
    window.localStorage.setItem(KEY, mode);
  } catch {
    /* private mode or blocked storage: the choice lasts for this visit */
  }
}

export function systemMode(): Mode {
  return media().matches ? 'dark' : 'light';
}

export function applyMode(mode: Mode) {
  document.documentElement.dataset.mode = mode;
  const meta = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  meta.forEach((el) => el.setAttribute('content', mode === 'dark' ? '#111316' : '#ffffff'));
}

/** Set the mode before React renders, and follow the system until the visitor picks one. */
export function restoreMode() {
  applyMode(readStoredMode() ?? systemMode());
  media().addEventListener('change', () => {
    if (!readStoredMode()) applyMode(systemMode());
  });
}

export function currentMode(): Mode {
  return document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light';
}
