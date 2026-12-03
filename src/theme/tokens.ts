import { CozyThemeId } from '@/types/stillness';

export interface ThemePalette {
  id: Exclude<CozyThemeId, 'system'>;
  name: string;
  isDark: boolean;
  isPro: boolean;
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceSubtle: string;
  border: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  primaryText: string;
  accent: string;
  accentSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  tabBarBg: string;
  shadow: string;
}

export const PALETTES: Record<Exclude<CozyThemeId, 'system'>, ThemePalette> = {
  linen: {
    id: 'linen',
    name: 'Warm Linen',
    isDark: false,
    isPro: false,
    background: '#F6F1E9',
    surface: '#FCF9F4',
    surfaceElevated: '#FFFFFF',
    surfaceSubtle: '#EFE8DC',
    border: '#E5DCCD',
    text: '#2F2A25',
    textSecondary: '#5F564E',
    textMuted: '#8B8177',
    primary: '#567461',
    primarySoft: '#E3ECE6',
    primaryText: '#FCF9F4',
    accent: '#C67658',
    accentSoft: '#F6E5DD',
    warning: '#C88D48',
    warningSoft: '#F7ECD9',
    danger: '#B35B4F',
    dangerSoft: '#F5E1DE',
    tabBarBg: '#FCF9F4',
    shadow: 'rgba(47, 42, 37, 0.06)',
  },
  hearth: {
    id: 'hearth',
    name: 'Hearth Charcoal',
    isDark: true,
    isPro: false,
    background: '#1B1816',
    surface: '#24201D',
    surfaceElevated: '#2D2824',
    surfaceSubtle: '#322C27',
    border: '#3B342F',
    text: '#F3ECE4',
    textSecondary: '#BDB3A8',
    textMuted: '#8B8076',
    primary: '#82A68E',
    primarySoft: '#27352C',
    primaryText: '#161412',
    accent: '#DA8B6C',
    accentSoft: '#3B2821',
    warning: '#DBA563',
    warningSoft: '#3A2E1F',
    danger: '#D4766B',
    dangerSoft: '#3C2320',
    tabBarBg: '#221E1B',
    shadow: 'rgba(0, 0, 0, 0.35)',
  },
  sage: {
    id: 'sage',
    name: 'Sage Mist',
    isDark: false,
    isPro: true,
    background: '#EEF2EC',
    surface: '#F7FAF6',
    surfaceElevated: '#FFFFFF',
    surfaceSubtle: '#E2EAE0',
    border: '#D5E0D3',
    text: '#232E27',
    textSecondary: '#4F5E54',
    textMuted: '#7B8A80',
    primary: '#4B6F5A',
    primarySoft: '#DCE9E0',
    primaryText: '#F7FAF6',
    accent: '#B9785E',
    accentSoft: '#F3E5DF',
    warning: '#BE8B48',
    warningSoft: '#F5EBD8',
    danger: '#B15A52',
    dangerSoft: '#F3E0DE',
    tabBarBg: '#F7FAF6',
    shadow: 'rgba(35, 46, 39, 0.06)',
  },
  dusk: {
    id: 'dusk',
    name: 'Amber Dusk',
    isDark: true,
    isPro: true,
    background: '#1E1714',
    surface: '#29201B',
    surfaceElevated: '#332822',
    surfaceSubtle: '#3A2E27',
    border: '#47382F',
    text: '#F7EDE2',
    textSecondary: '#C8B5A5',
    textMuted: '#938071',
    primary: '#D49A6A',
    primarySoft: '#3D2D20',
    primaryText: '#1E1714',
    accent: '#8EAD96',
    accentSoft: '#26342A',
    warning: '#E2B26B',
    warningSoft: '#3F321E',
    danger: '#D97B6C',
    dangerSoft: '#3F241F',
    tabBarBg: '#241B17',
    shadow: 'rgba(0, 0, 0, 0.4)',
  },
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 14,
  lg: 20,
  xl: 28,
  xxl: 40,
} as const;

export const Radii = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;
