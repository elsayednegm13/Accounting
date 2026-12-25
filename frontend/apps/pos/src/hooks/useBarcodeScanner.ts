import * as React from 'react';

/**
 * Keyboard-Wedge Barcode Scanner Hook:
 * Captures rapid scanner bursts (< 65ms between chars) terminated by Enter without stealing focus
 * from normal search or form inputs.
 */
export function useBarcodeScanner(onScan: (barcode: string) => void, enabled = true): void {
  const onScanRef = React.useRef(onScan);
  onScanRef.current = onScan;

  React.useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      return;
    }

    let buffer = '';
    let lastTime = 0;

    const handleKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      // Do not hijack typing inside inputs/textareas/selects
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }

      const now = Date.now();
      if (now - lastTime > 80) {
        buffer = '';
      }
      lastTime = now;

      if (event.key === 'Enter') {
        const scanned = buffer.trim();
        buffer = '';
        if (scanned.length >= 4) {
          event.preventDefault();
          onScanRef.current(scanned);
        }
        return;
      }

      if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        buffer += event.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled]);
}
