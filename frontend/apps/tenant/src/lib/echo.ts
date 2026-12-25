import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { API_BASE_URL } from './api';

export type TenantEchoInstance = Echo<'reverb'>;

declare global {
  interface Window {
    Pusher?: typeof Pusher;
  }
}

/**
 * Create a Laravel Reverb Echo client authenticated via Bearer + X-Tenant-Slug.
 * Returns null gracefully when Reverb key is absent or in non-browser/test environments.
 */
export function createTenantEcho(params: {
  token: string;
  tenantSlug: string;
}): TenantEchoInstance | null {
  const appKey = (import.meta.env.VITE_REVERB_APP_KEY as string | undefined) ?? '';
  if (!appKey || typeof window === 'undefined' || import.meta.env.MODE === 'test') {
    return null;
  }

  try {
    window.Pusher = Pusher;
    const host = (import.meta.env.VITE_REVERB_HOST as string | undefined) ?? '127.0.0.1';
    const port = Number((import.meta.env.VITE_REVERB_PORT as string | undefined) ?? '8080');
    const scheme = (import.meta.env.VITE_REVERB_SCHEME as string | undefined) ?? 'http';
    const forceTLS = scheme === 'https';

    return new Echo({
      broadcaster: 'reverb',
      key: appKey,
      wsHost: host,
      wsPort: port,
      wssPort: port,
      forceTLS,
      enabledTransports: ['ws', 'wss'],
      authEndpoint: `${API_BASE_URL}/api/v1/tenant/broadcasting/auth`,
      auth: {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${params.token}`,
          'X-Tenant-Slug': params.tenantSlug,
        },
      },
    });
  } catch {
    return null;
  }
}
