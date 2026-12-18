import { computed, watchEffect } from 'vue';
import { useDark, useToggle } from '@vueuse/core';

/**
 * Synchronizes Light/Dark polarity across:
 * - OS preference default (`prefers-color-scheme`) via `@vueuse/core` `useDark`
 * - `<html class="dark">` for Tailwind CSS v4 `@custom-variant dark`
 * - `document.documentElement.dataset.agThemeMode` (`light` | `dark`) for AG Grid `themeQuartz`
 */
export function useThemeMode() {
  const isDark = useDark({
    selector: 'html',
    attribute: 'class',
    valueDark: 'dark',
    valueLight: '',
    storageKey: 'camtviewer:color-scheme',
  });

  const toggleDark = useToggle(isDark);

  const themeMode = computed<'light' | 'dark'>(() => (isDark.value ? 'dark' : 'light'));

  watchEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.agThemeMode = themeMode.value;
    }
  });

  return {
    isDark,
    themeMode,
    toggleDark,
  };
}
