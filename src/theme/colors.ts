export const brand = {
  primary: '#6C63FF',
  secondary: '#FF6584',
  success: '#00C48C',
  warning: '#FFB800',
  danger: '#FF3D3D',
} as const;

export const lightThemeColors = {
  ...brand,
  background: '#F8F9FE',
  card: '#FFFFFF',
  text: '#1A1A2E',
  textMuted: '#6B7280',
  border: '#E5E7EB',
} as const;

export const darkThemeColors = {
  ...brand,
  background: '#0D0D1A',
  card: '#1A1A2E',
  text: '#F8F9FE',
  textMuted: '#9CA3AF',
  border: '#2D2D44',
} as const;

export type ThemeColors = typeof lightThemeColors | typeof darkThemeColors;
