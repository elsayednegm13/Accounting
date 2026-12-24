import { describe, expect, it } from 'vitest';
import {
  buildThemeCssVariables,
  evaluateBrandColor,
  getContrastRatio,
  getRelativeLuminance,
  hexToRgb,
  pickAccessibleForeground,
} from '../src/theme-engine';

describe('@accounting/shared theme-engine (WCAG contrast & CSS variables)', () => {
  it('converts hex to RGB and calculates exact WCAG luminance and contrast ratios', () => {
    expect(hexToRgb('#0F766E')).toEqual({ r: 15, g: 118, b: 110 });
    expect(hexToRgb('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(getRelativeLuminance('#000000')).toBe(0);
    expect(getRelativeLuminance('#FFFFFF')).toBe(1);
    expect(getContrastRatio('#000000', '#FFFFFF')).toBe(21);
    expect(getContrastRatio('#0F766E', '#0F766E')).toBe(1);
  });

  it('automatically picks dark foreground on light backgrounds and light foreground on dark backgrounds', () => {
    expect(pickAccessibleForeground('#FFFFFF')).toBe('#0F172A');
    expect(pickAccessibleForeground('#FDE047')).toBe('#0F172A');
    expect(pickAccessibleForeground('#0F766E')).toBe('#FFFFFF');
    expect(pickAccessibleForeground('#1E3A8A')).toBe('#FFFFFF');
  });

  it('evaluates brand colors and detects low-contrast light or dark mode warnings', () => {
    // Balanced accessible teal passes button AA, light mode, and dark mode
    const teal = evaluateBrandColor('#0F766E');
    expect(teal.passesButtonAA).toBe(true);
    expect(teal.passesLightMode).toBe(true);
    expect(teal.passesDarkMode).toBe(true);
    expect(teal.status).toBe('pass');
    expect(teal.warnings).toHaveLength(0);

    // Bright yellow has weak contrast on white light-mode surface
    const yellow = evaluateBrandColor('#FDE047');
    expect(yellow.recommendedForeground).toBe('#0F172A');
    expect(yellow.passesLightMode).toBe(false);
    expect(yellow.status).toBe('warning');
    expect(yellow.warnings.some((w) => w.code === 'LOW_LIGHT_SURFACE_CONTRAST')).toBe(true);

    // Very dark navy has weak contrast on dark-mode #0F172A surface
    const darkNavy = evaluateBrandColor('#0F172A');
    expect(darkNavy.passesDarkMode).toBe(false);
    expect(darkNavy.status).toBe('warning');
    expect(darkNavy.warnings.some((w) => w.code === 'LOW_DARK_SURFACE_CONTRAST')).toBe(true);
  });

  it('builds complete light and dark CSS variable maps with accessible foregrounds', () => {
    const vars = buildThemeCssVariables({
      primary: '#1D4ED8',
      accent: '#0EA5E9',
      radius: '0.75rem',
    });

    expect(vars.light['--brand-primary']).toBe('#1D4ED8');
    expect(vars.light['--brand-primary-foreground']).toBe('#FFFFFF');
    expect(vars.light['--brand-primary-hover']).toMatch(/^#[0-9A-F]{6}$/);
    expect(vars.light['--brand-primary-soft']).toMatch(/^#[0-9A-F]{6}$/);
    expect(vars.light['--brand-accent']).toBe('#0EA5E9');
    expect(vars.light['--radius']).toBe('0.75rem');

    expect(vars.dark['--brand-primary']).toMatch(/^#[0-9A-F]{6}$/);
    expect(vars.dark['--brand-primary-foreground']).toMatch(/^#[0-9A-F]{6}$/);
    expect(vars.dark['--brand-primary-hover']).toMatch(/^#[0-9A-F]{6}$/);
    expect(vars.dark['--brand-primary-soft']).toMatch(/^#[0-9A-F]{6}$/);
    expect(vars.dark['--radius']).toBe('0.75rem');
  });
});
