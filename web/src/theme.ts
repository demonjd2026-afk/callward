import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';
const KEY = 'callward-theme';

function stored(): Theme | null {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Applies a saved choice before the first paint. Without one, CSS follows the system setting. */
export function applyStoredTheme(): void {
  const theme = stored();
  if (theme) document.documentElement.dataset.theme = theme;
}

const listeners = new Set<(theme: Theme) => void>();

/** The theme in use. Every caller sees the same value, so the 3D door and the toggle stay in step. */
export function useTheme(): { theme: Theme; toggle: () => void } {
  const [theme, setTheme] = useState<Theme>(() => stored() ?? systemTheme());

  useEffect(() => {
    listeners.add(setTheme);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (!stored()) for (const listener of listeners) listener(media.matches ? 'dark' : 'light');
    };
    media.addEventListener('change', onChange);
    return () => {
      listeners.delete(setTheme);
      media.removeEventListener('change', onChange);
    };
  }, []);

  const toggle = useCallback(() => {
    const next: Theme = (document.documentElement.dataset.theme ?? systemTheme()) === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      // Storage can be unavailable; the choice then lasts for this visit.
    }
    for (const listener of listeners) listener(next);
  }, []);

  return { theme, toggle };
}
