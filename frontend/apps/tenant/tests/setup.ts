import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';
import { afterEach } from 'vitest';
import { clearTenantApiCache } from '../src/lib/api';

configure({ asyncUtilTimeout: 3000 });

afterEach(() => {
  clearTenantApiCache();
  try {
    window.sessionStorage?.clear();
  } catch {
    // Ignore
  }
});

if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  class ResizeObserverStub {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  globalThis.ResizeObserver = ResizeObserverStub;
}

// jsdom does not implement PointerEvent; map it to MouseEvent so clientX/clientY are preserved in swipe tests.
if (typeof window !== 'undefined' && typeof window.PointerEvent === 'undefined') {
  class PointerEventPolyfill extends window.MouseEvent {
    public readonly pointerId: number;
    public readonly pointerType: string;

    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params);
      this.pointerId = params.pointerId ?? 1;
      this.pointerType = params.pointerType ?? 'touch';
    }
  }
  Object.defineProperty(window, 'PointerEvent', {
    configurable: true,
    writable: true,
    value: PointerEventPolyfill,
  });
  Object.defineProperty(globalThis, 'PointerEvent', {
    configurable: true,
    writable: true,
    value: PointerEventPolyfill,
  });
}

// Node 26 exposes an experimental global `localStorage` getter that resolves to `undefined`
// without `--localstorage-file`, shadowing jsdom's Storage in Vitest. Provide an in-memory shim.
if (
  typeof window !== 'undefined' &&
  (!window.localStorage || typeof window.localStorage.getItem !== 'function')
) {
  const store = new Map<string, string>();
  const storageShim: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };

  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    writable: true,
    value: storageShim,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: storageShim,
  });
}

if (
  typeof window !== 'undefined' &&
  (!window.sessionStorage || typeof window.sessionStorage.getItem !== 'function')
) {
  const sessionStore = new Map<string, string>();
  const sessionShim: Storage = {
    get length() {
      return sessionStore.size;
    },
    clear() {
      sessionStore.clear();
    },
    getItem(key: string) {
      return sessionStore.has(key) ? (sessionStore.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(sessionStore.keys())[index] ?? null;
    },
    removeItem(key: string) {
      sessionStore.delete(key);
    },
    setItem(key: string, value: string) {
      sessionStore.set(key, String(value));
    },
  };

  Object.defineProperty(window, 'sessionStorage', {
    configurable: true,
    writable: true,
    value: sessionShim,
  });
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    writable: true,
    value: sessionShim,
  });
}
