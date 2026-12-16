export const colors = {
  // Deep stage & warm walnut surfaces
  bg: '#14100E',
  surface: '#1E1815',
  surfaceElevated: '#29211C',
  surfaceMuted: '#221B17',
  border: '#382D26',
  borderStrong: '#524237',

  // High-contrast warm ivory text
  textPrimary: '#F5EFE8',
  textSecondary: '#C8B9AA',
  textMuted: '#8E7F72',

  // Varnished amber / brass stage accents
  accent: '#C99A5B',
  accentHover: '#D8AD72',
  accentMuted: 'rgba(201, 154, 91, 0.16)',
  accentText: '#14100E',

  // Semantic accents
  urgentBg: 'rgba(217, 107, 67, 0.18)',
  urgentBorder: '#D96B43',
  urgentText: '#F5A587',

  successBg: 'rgba(54, 154, 101, 0.18)',
  successBorder: '#369A65',
  successText: '#7ADCA5',

  whatsappBg: '#1F8A55',
  whatsappText: '#FFFFFF',

  dangerBg: 'rgba(209, 77, 77, 0.16)',
  dangerBorder: '#D14D4D',
  dangerText: '#F59898',

  infoBg: 'rgba(201, 154, 91, 0.14)',
  infoBorder: '#9A784B',
  infoText: '#E7C89E',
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
  full: 999,
} as const;

export const typography = {
  h1: { fontSize: 26, lineHeight: 32, fontWeight: '700' as const },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: '700' as const },
  h3: { fontSize: 16, lineHeight: 22, fontWeight: '600' as const },
  body: { fontSize: 15, lineHeight: 21, fontWeight: '400' as const },
  bodyMedium: { fontSize: 15, lineHeight: 21, fontWeight: '500' as const },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  captionStrong: { fontSize: 13, lineHeight: 18, fontWeight: '600' as const },
  micro: { fontSize: 11, lineHeight: 15, fontWeight: '600' as const },
} as const;

export const MAX_CONTENT_WIDTH = 520;
