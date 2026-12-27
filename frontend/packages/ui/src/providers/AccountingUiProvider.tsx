import * as React from 'react';
import { DirectionProvider } from '@radix-ui/react-direction';
import { TooltipProvider } from '@radix-ui/react-tooltip';
import { Toaster } from 'sonner';
import {
  buildThemeCssVariables,
  evaluateBrandColor,
  isValidHexColor,
  type BrandColorEvaluation,
  type BrandThemeConfig,
} from '@accounting/shared';

export type Direction = 'rtl' | 'ltr';
export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedThemeMode = 'light' | 'dark';

export interface AccountingUiContextValue {
  direction: Direction;
  setDirection: (dir: Direction) => void;
  toggleDirection: () => void;
  themeMode: ThemeMode;
  resolvedTheme: ResolvedThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  brandTheme: BrandThemeConfig;
  setBrandTheme: (theme: BrandThemeConfig) => void;
  brandEvaluation: BrandColorEvaluation;
}

const DEFAULT_BRAND_THEME: BrandThemeConfig = {
  primary: '#0F766E',
  accent: '#0284C7',
  radius: '0.5rem',
};

const AccountingUiContext = React.createContext<AccountingUiContextValue | null>(null);

function detectSystemTheme(): ResolvedThemeMode {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'light';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export interface AccountingUiProviderProps {
  children: React.ReactNode;
  defaultDirection?: Direction;
  direction?: Direction;
  onDirectionChange?: (dir: Direction) => void;
  defaultThemeMode?: ThemeMode;
  themeMode?: ThemeMode;
  onThemeModeChange?: (mode: ThemeMode) => void;
  defaultBrandTheme?: BrandThemeConfig;
  brandTheme?: BrandThemeConfig;
  onBrandThemeChange?: (theme: BrandThemeConfig) => void;
  locale?: string;
  disableToaster?: boolean;
}

export function AccountingUiProvider({
  children,
  defaultDirection = 'rtl',
  direction: controlledDirection,
  onDirectionChange,
  defaultThemeMode = 'light',
  themeMode: controlledThemeMode,
  onThemeModeChange,
  defaultBrandTheme = DEFAULT_BRAND_THEME,
  brandTheme: controlledBrandTheme,
  onBrandThemeChange,
  locale,
  disableToaster = false,
}: AccountingUiProviderProps): React.JSX.Element {
  const [internalDirection, setInternalDirection] = React.useState<Direction>(defaultDirection);
  const [internalThemeMode, setInternalThemeMode] = React.useState<ThemeMode>(defaultThemeMode);
  const [internalBrandTheme, setInternalBrandTheme] = React.useState<BrandThemeConfig>(defaultBrandTheme);
  const [systemTheme, setSystemTheme] = React.useState<ResolvedThemeMode>(() => detectSystemTheme());

  const direction = controlledDirection ?? internalDirection;
  const themeMode = controlledThemeMode ?? internalThemeMode;
  const brandTheme = controlledBrandTheme ?? internalBrandTheme;
  const resolvedTheme: ResolvedThemeMode = themeMode === 'system' ? systemTheme : themeMode;

  const setDirection = React.useCallback(
    (next: Direction) => {
      if (controlledDirection === undefined) {
        setInternalDirection(next);
      }
      onDirectionChange?.(next);
    },
    [controlledDirection, onDirectionChange]
  );

  const toggleDirection = React.useCallback(() => {
    setDirection(direction === 'rtl' ? 'ltr' : 'rtl');
  }, [direction, setDirection]);

  const setThemeMode = React.useCallback(
    (next: ThemeMode) => {
      if (controlledThemeMode === undefined) {
        setInternalThemeMode(next);
      }
      onThemeModeChange?.(next);
    },
    [controlledThemeMode, onThemeModeChange]
  );

  const setBrandTheme = React.useCallback(
    (next: BrandThemeConfig) => {
      if (controlledBrandTheme === undefined) {
        setInternalBrandTheme(next);
      }
      onBrandThemeChange?.(next);
    },
    [controlledBrandTheme, onBrandThemeChange]
  );

  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent): void => {
      setSystemTheme(event.matches ? 'dark' : 'light');
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  const safePrimary = isValidHexColor(brandTheme.primary)
    ? brandTheme.primary
    : DEFAULT_BRAND_THEME.primary;

  const brandEvaluation = React.useMemo(() => evaluateBrandColor(safePrimary), [safePrimary]);

  React.useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }

    const root = document.documentElement;
    root.dir = direction;
    root.lang = locale ?? (direction === 'rtl' ? 'ar' : 'en');

    if (resolvedTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    const cssVarSet = buildThemeCssVariables({
      ...brandTheme,
      primary: safePrimary,
    });
    const activeVars = resolvedTheme === 'dark' ? cssVarSet.dark : cssVarSet.light;

    for (const [varName, value] of Object.entries(activeVars)) {
      root.style.setProperty(varName, value);
    }
    if (activeVars['--brand-accent']) {
      root.style.setProperty('--brand-secondary', activeVars['--brand-accent']);
    }
  }, [direction, locale, resolvedTheme, brandTheme, safePrimary]);

  const contextValue = React.useMemo<AccountingUiContextValue>(
    () => ({
      direction,
      setDirection,
      toggleDirection,
      themeMode,
      resolvedTheme,
      setThemeMode,
      brandTheme,
      setBrandTheme,
      brandEvaluation,
    }),
    [
      direction,
      setDirection,
      toggleDirection,
      themeMode,
      resolvedTheme,
      setThemeMode,
      brandTheme,
      setBrandTheme,
      brandEvaluation,
    ]
  );

  return (
    <AccountingUiContext.Provider value={contextValue}>
      <DirectionProvider dir={direction}>
        <TooltipProvider delayDuration={250}>
          {children}
          {!disableToaster && (
            <Toaster
              dir={direction}
              theme={resolvedTheme}
              position={direction === 'rtl' ? 'top-left' : 'top-right'}
              richColors
              closeButton
            />
          )}
        </TooltipProvider>
      </DirectionProvider>
    </AccountingUiContext.Provider>
  );
}

export const ThemeProvider = AccountingUiProvider;

export function useAccountingUi(): AccountingUiContextValue {
  const ctx = React.useContext(AccountingUiContext);
  if (!ctx) {
    throw new Error('useAccountingUi must be used within an <AccountingUiProvider>.');
  }
  return ctx;
}

export function useOptionalAccountingUi(): AccountingUiContextValue | null {
  return React.useContext(AccountingUiContext);
}
