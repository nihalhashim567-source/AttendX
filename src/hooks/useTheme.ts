import {useEffect, useState} from 'react';
import {ThemeMode} from '../types/attendance';
import {loadThemeMode, saveThemeMode} from '../services/storage';

export function useTheme() {
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode());
  const [resolvedDark, setResolvedDark] = useState<boolean>(false);

  useEffect(() => {
    saveThemeMode(themeMode);

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const shouldBeDark = themeMode === 'dark' || (themeMode === 'system' && media.matches);
      setResolvedDark(shouldBeDark);
      document.documentElement.classList.toggle('dark', shouldBeDark);
    };

    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [themeMode]);

  const cycleTheme = () => {
    setThemeMode((prev) => (prev === 'light' ? 'dark' : prev === 'dark' ? 'system' : 'light'));
  };

  return {themeMode, setThemeMode, resolvedDark, cycleTheme};
}
