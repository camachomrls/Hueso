export type ThemeResolvedMode = 'dark' | 'light';

export interface ThemeColors {
  mode: ThemeResolvedMode;
  bg: string;
  sidebarBg: string;
  headerBg: string;
  headerText: string;
  headerSubtle: string;
  card: string;
  innerCard: string;
  surface: string;
  surfaceElevated: string;
  chipBg: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSoft: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentHover: string;
  accentMuted: string;
  accentText: string;
  instrumentBg: string;
  instrumentText: string;
  instrumentBorder: string;
  urgent: string;
  urgentBg: string;
  urgentStripBg: string;
  urgentBorder: string;
  urgentText: string;
  urgentPillBg: string;
  urgentPillText: string;
  stageEmerald: string;
  onStageEmerald: string;
  emeraldPillBg: string;
  emeraldPillBorder: string;
  emeraldPillText: string;
  successBg: string;
  successBorder: string;
  successText: string;
  whatsappBg: string;
  whatsappText: string;
  dangerBg: string;
  dangerBorder: string;
  dangerText: string;
  infoBg: string;
  infoBorder: string;
  infoText: string;
}

export const darkTheme: ThemeColors = {
  mode: 'dark',
  bg: '#11100F',
  sidebarBg: '#161412',
  headerBg: '#11100F',
  headerText: '#F5F2EB',
  headerSubtle: '#A39E93',
  card: '#1C1A18',
  innerCard: '#161412',
  surface: '#1C1A18',
  surfaceElevated: '#262320',
  chipBg: '#262320',
  border: '#2E2A26',
  borderStrong: '#433D37',
  textPrimary: '#F5F2EB',
  textSoft: '#D6D2C9',
  textSecondary: '#A39E93',
  textMuted: '#736E66',
  accent: '#E5A03C',
  accentHover: '#F5C26B',
  accentMuted: 'rgba(229, 160, 60, 0.16)',
  accentText: '#11100F',
  instrumentBg: '#2D2214',
  instrumentText: '#F5C26B',
  instrumentBorder: '#574020',
  urgent: '#F04438',
  urgentBg: 'rgba(240, 68, 56, 0.16)',
  urgentStripBg: 'rgba(240, 68, 56, 0.08)',
  urgentBorder: '#F04438',
  urgentText: '#FDA29B',
  urgentPillBg: '#F04438',
  urgentPillText: '#11100F',
  stageEmerald: '#2B6A58',
  onStageEmerald: '#FFFFFF',
  emeraldPillBg: '#132A1E',
  emeraldPillBorder: 'rgba(74, 222, 128, 0.28)',
  emeraldPillText: '#4ADE80',
  successBg: '#132A1E',
  successBorder: 'rgba(74, 222, 128, 0.35)',
  successText: '#4ADE80',
  whatsappBg: '#2B6A58',
  whatsappText: '#FFFFFF',
  dangerBg: 'rgba(240, 68, 56, 0.15)',
  dangerBorder: '#D92D20',
  dangerText: '#FDA29B',
  infoBg: 'rgba(229, 160, 60, 0.12)',
  infoBorder: '#7D5B26',
  infoText: '#F5C26B',
};

export const lightTheme: ThemeColors = {
  mode: 'light',
  bg: '#F2EBE0',
  sidebarBg: '#FFFDF9',
  headerBg: '#F2EBE0',
  headerText: '#181412',
  headerSubtle: '#635B52',
  card: '#FFFDF9',
  innerCard: '#F5EFE4',
  surface: '#FFFDF9',
  surfaceElevated: '#EAE0D0',
  chipBg: '#EAE0D0',
  border: '#E2D7C5',
  borderStrong: '#C8B9A3',
  textPrimary: '#181412',
  textSoft: '#3E3832',
  textSecondary: '#635B52',
  textMuted: '#8B8175',
  accent: '#C85525',
  accentHover: '#B5481C',
  accentMuted: 'rgba(200, 85, 37, 0.12)',
  accentText: '#FFFDF9',
  instrumentBg: '#2D2214',
  instrumentText: '#F5C26B',
  instrumentBorder: '#43311A',
  urgent: '#D92D20',
  urgentBg: '#FEE4E2',
  urgentStripBg: '#FDF3F1',
  urgentBorder: '#D92D20',
  urgentText: '#B42318',
  urgentPillBg: '#D92D20',
  urgentPillText: '#FFFDF9',
  stageEmerald: '#2B6A58',
  onStageEmerald: '#FFFFFF',
  emeraldPillBg: '#E6F2EE',
  emeraldPillBorder: 'rgba(29, 91, 71, 0.25)',
  emeraldPillText: '#1D5B47',
  successBg: '#E6F2EE',
  successBorder: 'rgba(29, 91, 71, 0.30)',
  successText: '#1D5B47',
  whatsappBg: '#2B6A58',
  whatsappText: '#FFFFFF',
  dangerBg: '#FEE4E2',
  dangerBorder: '#D92D20',
  dangerText: '#B42318',
  infoBg: '#FDF3E7',
  infoBorder: '#E5A03C',
  infoText: '#9A441A',
};

export const fonts = {
  headingSemiBold: 'PlusJakartaSans_600SemiBold',
  headingBold: 'PlusJakartaSans_700Bold',
  body: 'InstrumentSans_400Regular',
  bodyMedium: 'InstrumentSans_500Medium',
  bodySemiBold: 'InstrumentSans_600SemiBold',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  card: 14,
  full: 999,
} as const;

export const tabularNums = {
  fontVariant: ['tabular-nums'] as const,
};

export const typography = {
  h1: {
    fontFamily: fonts.headingBold,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.45,
  },
  h2: {
    fontFamily: fonts.headingBold,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.3,
  },
  h3: {
    fontFamily: fonts.headingSemiBold,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: -0.15,
  },
  price: {
    fontFamily: fonts.headingBold,
    fontSize: 17,
    lineHeight: 22,
    ...tabularNums,
  },
  priceHero: {
    fontFamily: fonts.headingBold,
    fontSize: 28,
    lineHeight: 34,
    ...tabularNums,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
  },
  bodyMedium: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    lineHeight: 20,
  },
  bodySemiBold: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 14,
    lineHeight: 20,
  },
  caption: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
  },
  captionStrong: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 13,
    lineHeight: 18,
  },
  micro: {
    fontFamily: fonts.bodySemiBold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.35,
  },
} as const;

export const breakpoints = {
  desktop: 768,
  authSplit: 900,
} as const;

export const contentWidths = {
  feed: 980,
  detail: 680,
  auth: 440,
} as const;

// Legacy alias kept for safe fallback
export const colors = darkTheme;
