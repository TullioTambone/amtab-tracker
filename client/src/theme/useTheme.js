import { useCallback, useEffect, useState } from 'react';

const KEY = 'theme'; // 'system' | 'light' | 'dark'
const mq = () => window.matchMedia('(prefers-color-scheme: dark)');

function resolve(pref) {
  if (pref === 'light' || pref === 'dark') return pref;
  return mq().matches ? 'dark' : 'light';
}

function apply(theme) {
  document.documentElement.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0f1012' : '#4F7A5A');
}

/** Da chiamare prima del render per evitare il lampo di tema sbagliato. */
export function initTheme() {
  apply(resolve(localStorage.getItem(KEY) || 'system'));
}

export function useTheme() {
  const [pref, setPref] = useState(() => localStorage.getItem(KEY) || 'system');
  const [theme, setTheme] = useState(() => resolve(pref));

  useEffect(() => {
    const t = resolve(pref);
    setTheme(t);
    apply(t);
    if (pref !== 'system') return;
    const m = mq();
    const on = () => {
      const t2 = resolve('system');
      setTheme(t2);
      apply(t2);
    };
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [pref]);

  const choose = useCallback((p) => {
    localStorage.setItem(KEY, p);
    setPref(p);
    window.dispatchEvent(new Event('themechange'));
  }, []);

  // Sincronizza più istanze dell'hook
  useEffect(() => {
    const on = () => setPref(localStorage.getItem(KEY) || 'system');
    window.addEventListener('themechange', on);
    return () => window.removeEventListener('themechange', on);
  }, []);

  return { pref, theme, choose };
}
