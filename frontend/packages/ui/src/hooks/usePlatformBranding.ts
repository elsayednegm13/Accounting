import * as React from 'react';
import {
  applyDocumentBranding,
  fetchPublicPlatformBranding,
  getCachedPlatformBranding,
  setCachedPlatformBranding,
  subscribePlatformBranding,
  type PublicPlatformBranding,
} from '@accounting/shared';

export interface UsePlatformBrandingOptions {
  apiBaseUrl?: string | null;
  autoFetch?: boolean;
  autoApplyFavicon?: boolean;
  title?: string;
}

export interface UsePlatformBrandingResult {
  branding: PublicPlatformBranding;
  loading: boolean;
  refresh: () => Promise<PublicPlatformBranding>;
  updateBranding: (partial: Partial<PublicPlatformBranding>) => PublicPlatformBranding;
}

export function usePlatformBranding(
  options: UsePlatformBrandingOptions = {}
): UsePlatformBrandingResult {
  const { apiBaseUrl, autoFetch = true, autoApplyFavicon = true, title } = options;
  const [branding, setBranding] = React.useState<PublicPlatformBranding>(() =>
    getCachedPlatformBranding()
  );
  const [loading, setLoading] = React.useState<boolean>(false);

  React.useEffect(() => {
    const unsubscribe = subscribePlatformBranding((next) => {
      setBranding(next);
    });
    return unsubscribe;
  }, []);

  React.useEffect(() => {
    if (!autoFetch) {
      return;
    }

    let cancelled = false;
    setLoading(true);

    void fetchPublicPlatformBranding(apiBaseUrl)
      .then((res) => {
        if (!cancelled) {
          setBranding(res);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, autoFetch]);

  React.useEffect(() => {
    applyDocumentBranding({
      title,
      faviconUrl: autoApplyFavicon ? branding.favicon_url : null,
    });
  }, [title, autoApplyFavicon, branding.favicon_url]);

  const refresh = React.useCallback(async (): Promise<PublicPlatformBranding> => {
    setLoading(true);
    try {
      const next = await fetchPublicPlatformBranding(apiBaseUrl, { force: true });
      setBranding(next);
      return next;
    } finally {
      setLoading(false);
    }
  }, [apiBaseUrl]);

  const updateBranding = React.useCallback(
    (partial: Partial<PublicPlatformBranding>): PublicPlatformBranding => {
      const next = setCachedPlatformBranding(partial);
      setBranding(next);
      return next;
    },
    []
  );

  return { branding, loading, refresh, updateBranding };
}
