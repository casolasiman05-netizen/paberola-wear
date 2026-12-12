'use client';

import React, { useEffect, useState } from 'react';

export type CustomerTheme = 'light' | 'dark';

const STORAGE_KEY = 'celeste-cust-theme';
const THEME_EVENT = 'celeste-theme-change';

/**
 * Persists and synchronizes the Celeste customer/storefront/login color mode.
 */
export function useCustomerTheme(): [CustomerTheme, () => void] {
  const [theme, setTheme] = useState<CustomerTheme>('light');

  useEffect(() => {
    const syncFromStorage = () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved === 'dark' || saved === 'light') {
          setTheme(saved);
        }
      } catch {
        // ignore storage errors
      }
    };
    requestAnimationFrame(syncFromStorage);
    window.addEventListener(THEME_EVENT, syncFromStorage);
    return () => window.removeEventListener(THEME_EVENT, syncFromStorage);
  }, []);

  function toggleTheme() {
    const next: CustomerTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
      window.dispatchEvent(new Event(THEME_EVENT));
    } catch {
      // ignore storage errors
    }
  }

  return [theme, toggleTheme];
}

/**
 * Editorial sun/moon toggle button styled for the customer header icon bar.
 */
export function CustomerThemeButton({
  theme,
  onToggle,
}: {
  theme: CustomerTheme;
  onToggle: () => void;
}) {
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {isDark ? (
        <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      ) : (
        <svg className="svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
        </svg>
      )}
    </button>
  );
}
