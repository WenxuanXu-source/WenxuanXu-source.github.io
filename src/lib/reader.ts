export type ReaderSize = 'sm' | 'md' | 'lg';
export type ReaderMeasure = 'narrow' | 'normal' | 'wide';

export interface ReaderSettings {
  size: ReaderSize;
  measure: ReaderMeasure;
}

const STORAGE_KEY = 'wxb-reader';
const SIZES: ReaderSize[] = ['sm', 'md', 'lg'];
const MEASURES: ReaderMeasure[] = ['narrow', 'normal', 'wide'];
const DEFAULTS: ReaderSettings = { size: 'md', measure: 'normal' };

export function readReader(): ReaderSettings {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '') as Partial<ReaderSettings>;
    return {
      size: SIZES.includes(stored.size as ReaderSize) ? stored.size as ReaderSize : DEFAULTS.size,
      measure: MEASURES.includes(stored.measure as ReaderMeasure) ? stored.measure as ReaderMeasure : DEFAULTS.measure,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function applyReader(settings: ReaderSettings = readReader()): void {
  const root = document.documentElement;
  root.dataset.readerSize = settings.size;
  root.dataset.readerMeasure = settings.measure;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Private mode: the choice still applies to this page.
  }
}

/** Keeps a second tab's choice in sync with the one being read. */
export function watchReader(onChange: () => void): void {
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY) return;
    applyReader(readReader());
    onChange();
  });
}

export function cycleTheme(): string {
  const root = document.documentElement;
  const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  root.setAttribute('data-theme', next);
  try {
    localStorage.setItem('wxb-theme', next);
  } catch {
    // Storage may be unavailable; the theme still applies for this page.
  }
  window.dispatchEvent(new CustomEvent('wxb-theme', { detail: next }));
  return next;
}
