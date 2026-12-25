import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import { API_BASE_URL } from './api';
import { getActivePosTenantSlug, getPosToken } from './tenant';

declare global {
  interface Window {
    Pusher?: typeof Pusher;
  }
}

export function createPosEchoClient(): Echo<'reverb'> | null {
  if (typeof window === 'undefined' || import.meta.env.MODE === 'test') {
    return null;
  }

  const token = getPosToken();
  const key = (import.meta.env.VITE_REVERB_APP_KEY as string | undefined) ?? '';
  if (!token || !key) {
    return null;
  }

  window.Pusher = Pusher;

  const host = (import.meta.env.VITE_REVERB_HOST as string | undefined) ?? '127.0.0.1';
  const port = Number((import.meta.env.VITE_REVERB_PORT as string | undefined) ?? 8080);
  const scheme = (import.meta.env.VITE_REVERB_SCHEME as string | undefined) ?? 'http';

  return new Echo({
    broadcaster: 'reverb',
    key,
    wsHost: host,
    wsPort: port,
    wssPort: port,
    forceTLS: scheme === 'https',
    enabledTransports: ['ws', 'wss'],
    authEndpoint: `${API_BASE_URL}/api/v1/tenant/broadcasting/auth`,
    auth: {
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Tenant-Slug': getActivePosTenantSlug(),
        Accept: 'application/json',
      },
    },
  });
}
