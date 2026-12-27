/**
 * Strictly validates an internal SPA redirect target to prevent Open Redirect attacks.
 * Only relative paths starting with a single `/` (never `//`, `/\`, or protocol URLs) are accepted.
 */
export function sanitizeInternalRedirect(
  raw: string | null | undefined,
  fallback = '/'
): string {
  if (!raw || typeof raw !== 'string') {
    return fallback;
  }

  const trimmed = raw.trim();
  if (
    trimmed === '' ||
    !trimmed.startsWith('/') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\') ||
    trimmed.includes('://') ||
    /[\r\n\t]/.test(trimmed)
  ) {
    return fallback;
  }

  // Avoid redirect loops back to auth entry routes
  if (
    trimmed === '/login' ||
    trimmed.startsWith('/login?') ||
    trimmed === '/auth/handoff' ||
    trimmed.startsWith('/auth/handoff?')
  ) {
    return fallback;
  }

  return trimmed;
}
