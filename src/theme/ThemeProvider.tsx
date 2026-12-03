import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { CozyThemeId } from '@/types/stillness';

import { PALETTES, ThemePalette } from './tokens';

interface ThemeContextValue {
  palette: ThemePalette;
  themeId: CozyThemeId;
}

const ThemeContext = createContext<ThemeContextValue>({
  palette: PALETTES.linen,
  themeId: 'system',
});

export function CozyThemeProvider({
  themeId,
  children,
}: {
  themeId: CozyThemeId;
  children: React.ReactNode;
}) {
  const systemScheme = useColorScheme();

  const palette = useMemo(() => {
    if (themeId === 'system') {
      return systemScheme === 'dark' ? PALETTES.hearth : PALETTES.linen;
    }
    return PALETTES[themeId] ?? PALETTES.linen;
  }, [themeId, systemScheme]);

  const value = useMemo(() => ({ palette, themeId }), [palette, themeId]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useCozyTheme() {
  return useContext(ThemeContext);
}
