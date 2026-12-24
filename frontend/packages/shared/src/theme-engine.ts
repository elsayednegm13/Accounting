export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface ContrastWarning {
  code: 'LOW_BUTTON_CONTRAST' | 'LOW_LIGHT_SURFACE_CONTRAST' | 'LOW_DARK_SURFACE_CONTRAST';
  ar: string;
  en: string;
}

export interface BrandColorEvaluation {
  hex: string;
  recommendedForeground: string;
  foregroundContrast: number;
  lightSurfaceContrast: number;
  darkSurfaceContrast: number;
  passesButtonAA: boolean;
  passesLightMode: boolean;
  passesDarkMode: boolean;
  level: 'AAA' | 'AA' | 'AA-large' | 'fail';
  status: 'pass' | 'warning' | 'fail';
  warnings: ContrastWarning[];
}

export interface BrandThemeConfig {
  primary: string;
  accent?: string;
  radius?: string;
}

export interface ThemeCssVariablesSet {
  light: Record<string, string>;
  dark: Record<string, string>;
}

const LIGHT_SURFACE_HEX = '#FFFFFF';
const DARK_SURFACE_HEX = '#0F172A';
const DARK_TEXT_HEX = '#0F172A';
const LIGHT_TEXT_HEX = '#FFFFFF';

const HEX_SHORT_REGEX = /^#?([0-9a-f]{3})$/i;
const HEX_FULL_REGEX = /^#?([0-9a-f]{6})$/i;

export function normalizeHex(hex: string): string {
  const trimmed = hex.trim();
  const shortMatch = HEX_SHORT_REGEX.exec(trimmed);
  if (shortMatch && shortMatch[1]) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }

  const fullMatch = HEX_FULL_REGEX.exec(trimmed);
  if (fullMatch && fullMatch[1]) {
    return `#${fullMatch[1]}`.toUpperCase();
  }

  throw new Error(`Invalid hex color: "${hex}". Expected #RGB or #RRGGBB.`);
}

export function isValidHexColor(hex: string): boolean {
  const trimmed = hex.trim();
  return HEX_SHORT_REGEX.test(trimmed) || HEX_FULL_REGEX.test(trimmed);
}

export function hexToRgb(hex: string): RgbColor {
  const normalized = normalizeHex(hex).slice(1);
  return {
    r: parseInt(normalized.slice(0, 2), 16),
    g: parseInt(normalized.slice(2, 4), 16),
    b: parseInt(normalized.slice(4, 6), 16),
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const clampByte = (value: number): string =>
    Math.max(0, Math.min(255, Math.round(value)))
      .toString(16)
      .padStart(2, '0');

  return `#${clampByte(r)}${clampByte(g)}${clampByte(b)}`.toUpperCase();
}

function linearizeChannel(channel255: number): number {
  const sRgb = channel255 / 255;
  return sRgb <= 0.04045 ? sRgb / 12.92 : Math.pow((sRgb + 0.055) / 1.055, 2.4);
}

/**
 * WCAG 2.1 relative luminance in range [0, 1].
 */
export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const rLin = linearizeChannel(r);
  const gLin = linearizeChannel(g);
  const bLin = linearizeChannel(b);
  return 0.2126 * rLin + 0.7152 * gLin + 0.0722 * bLin;
}

/**
 * WCAG 2.1 contrast ratio in range [1, 21].
 */
export function getContrastRatio(hex1: string, hex2: string): number {
  const lum1 = getRelativeLuminance(hex1);
  const lum2 = getRelativeLuminance(hex2);
  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * Automatically selects either a dark or light accessible text color for a given background.
 */
export function pickAccessibleForeground(
  bgHex: string,
  darkHex: string = DARK_TEXT_HEX,
  lightHex: string = LIGHT_TEXT_HEX
): string {
  const darkRatio = getContrastRatio(bgHex, darkHex);
  const lightRatio = getContrastRatio(bgHex, lightHex);
  return darkRatio >= lightRatio ? normalizeHex(darkHex) : normalizeHex(lightHex);
}

/**
 * Mix two hex colors linearly by weight of `mixHex` in [0, 1].
 */
export function mixHexColors(baseHex: string, mixHex: string, weight: number): string {
  const clamped = Math.max(0, Math.min(1, weight));
  const base = hexToRgb(baseHex);
  const mix = hexToRgb(mixHex);

  return rgbToHex({
    r: base.r * (1 - clamped) + mix.r * clamped,
    g: base.g * (1 - clamped) + mix.g * clamped,
    b: base.b * (1 - clamped) + mix.b * clamped,
  });
}

/**
 * Evaluate a tenant brand color against WCAG AA contrast guidelines for buttons,
 * light surfaces, and dark surfaces, returning bilingual guidance warnings.
 */
export function evaluateBrandColor(hex: string): BrandColorEvaluation {
  const normalized = normalizeHex(hex);
  const recommendedForeground = pickAccessibleForeground(normalized);
  const foregroundContrast = getContrastRatio(normalized, recommendedForeground);
  const lightSurfaceContrast = getContrastRatio(normalized, LIGHT_SURFACE_HEX);
  const darkSurfaceContrast = getContrastRatio(normalized, DARK_SURFACE_HEX);

  const passesButtonAA = foregroundContrast >= 4.5;
  const passesLightMode = lightSurfaceContrast >= 3.0;
  const passesDarkMode = darkSurfaceContrast >= 3.0;

  const warnings: ContrastWarning[] = [];

  if (!passesButtonAA) {
    warnings.push({
      code: 'LOW_BUTTON_CONTRAST',
      ar: `تباين النص على لون الهوية ضعيف (${foregroundContrast}:1). يتطلب معيار WCAG AA نسبة 4.5:1 على الأقل.`,
      en: `Button text contrast is too low (${foregroundContrast}:1). WCAG AA requires at least 4.5:1.`,
    });
  }

  if (!passesLightMode) {
    warnings.push({
      code: 'LOW_LIGHT_SURFACE_CONTRAST',
      ar: `اللون المختار فاتح جداً على الخلفية النهارية (تباين ${lightSurfaceContrast}:1). يُنصح بدرجة أغمق لتحسين وضوح الروابط والأيقونات.`,
      en: `Selected brand color is too light on light backgrounds (${lightSurfaceContrast}:1). Choose a darker shade for clearer links and accents.`,
    });
  }

  if (!passesDarkMode) {
    warnings.push({
      code: 'LOW_DARK_SURFACE_CONTRAST',
      ar: `اللون المختار داكن جداً على الخلفية الليلية (تباين ${darkSurfaceContrast}:1). قد تبدو الروابط والأيقونات باهتة في الوضع الليلي.`,
      en: `Selected brand color is too dark on dark backgrounds (${darkSurfaceContrast}:1). Accents may appear muted in dark mode.`,
    });
  }

  let level: BrandColorEvaluation['level'];
  if (foregroundContrast >= 7.0 && passesLightMode && passesDarkMode) {
    level = 'AAA';
  } else if (passesButtonAA && passesLightMode && passesDarkMode) {
    level = 'AA';
  } else if (passesButtonAA) {
    level = 'AA-large';
  } else {
    level = 'fail';
  }

  const status: BrandColorEvaluation['status'] = !passesButtonAA
    ? 'fail'
    : warnings.length > 0
      ? 'warning'
      : 'pass';

  return {
    hex: normalized,
    recommendedForeground,
    foregroundContrast,
    lightSurfaceContrast,
    darkSurfaceContrast,
    passesButtonAA,
    passesLightMode,
    passesDarkMode,
    level,
    status,
    warnings,
  };
}

/**
 * Build complete CSS custom property maps for Light and Dark modes from a brand config.
 */
export function buildThemeCssVariables(config: BrandThemeConfig): ThemeCssVariablesSet {
  const primary = normalizeHex(config.primary);
  const accent = config.accent && isValidHexColor(config.accent)
    ? normalizeHex(config.accent)
    : mixHexColors(primary, '#0EA5E9', 0.35);
  const radius = config.radius ?? '0.5rem';

  const primaryForeground = pickAccessibleForeground(primary);
  const accentForeground = pickAccessibleForeground(accent);

  // Light mode tokens
  const lightHover = mixHexColors(primary, '#000000', 0.14);
  const lightSoft = mixHexColors(primary, '#FFFFFF', 0.88);
  const lightSoftForeground = getContrastRatio(primary, lightSoft) >= 4.5
    ? primary
    : mixHexColors(primary, '#000000', 0.35);

  // Dark mode tokens: gently lift very dark brand colors so UI accents stay readable on #0F172A
  const darkPrimary = getContrastRatio(primary, DARK_SURFACE_HEX) < 3.0
    ? mixHexColors(primary, '#FFFFFF', 0.32)
    : primary;
  const darkPrimaryForeground = pickAccessibleForeground(darkPrimary);
  const darkHover = mixHexColors(darkPrimary, '#FFFFFF', 0.12);
  const darkSoft = mixHexColors(darkPrimary, DARK_SURFACE_HEX, 0.78);
  const darkSoftForeground = pickAccessibleForeground(darkSoft, DARK_TEXT_HEX, '#F8FAFC');
  const darkAccent = getContrastRatio(accent, DARK_SURFACE_HEX) < 3.0
    ? mixHexColors(accent, '#FFFFFF', 0.28)
    : accent;
  const darkAccentForeground = pickAccessibleForeground(darkAccent);

  return {
    light: {
      '--brand-primary': primary,
      '--brand-primary-foreground': primaryForeground,
      '--brand-primary-hover': lightHover,
      '--brand-primary-soft': lightSoft,
      '--brand-primary-soft-foreground': lightSoftForeground,
      '--brand-accent': accent,
      '--brand-accent-foreground': accentForeground,
      '--radius': radius,
    },
    dark: {
      '--brand-primary': darkPrimary,
      '--brand-primary-foreground': darkPrimaryForeground,
      '--brand-primary-hover': darkHover,
      '--brand-primary-soft': darkSoft,
      '--brand-primary-soft-foreground': darkSoftForeground,
      '--brand-accent': darkAccent,
      '--brand-accent-foreground': darkAccentForeground,
      '--radius': radius,
    },
  };
}
