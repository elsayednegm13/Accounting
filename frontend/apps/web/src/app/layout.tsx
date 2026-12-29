import type { Metadata } from 'next';
import './globals.css';
import {
  fetchPublicSite,
  resolveBrandFavicon,
  resolveCanonicalBaseUrl,
  resolveMetadataBase,
  resolveOgImageUrl,
  resolveSiteSeo,
} from '../lib/public-site';

function splitKeywords(ar: string, en: string): string[] {
  return `${ar},${en}`
    .split(/[,،\n]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export async function generateMetadata(): Promise<Metadata> {
  const site = await fetchPublicSite();
  const seo = resolveSiteSeo(site);
  const canonicalBase = resolveCanonicalBaseUrl(site);
  const metadataBase = resolveMetadataBase(site);
  const faviconUrl = resolveBrandFavicon(site) || '/images/accura-logo.png';
  const ogImageUrl = resolveOgImageUrl(site);
  const platformNameAr = site.branding.ar.platform_name || 'أكيورا ستور';
  const twitterHandle = seo.twitter_handle
    ? seo.twitter_handle.startsWith('@')
      ? seo.twitter_handle
      : `@${seo.twitter_handle}`
    : undefined;

  return {
    metadataBase,
    title: {
      default: seo.meta_title_ar,
      template: `%s | ${platformNameAr}`,
    },
    description: seo.meta_description_ar,
    keywords: splitKeywords(seo.keywords_ar, seo.keywords_en),
    alternates: {
      canonical: '/',
    },
    openGraph: {
      type: 'website',
      locale: 'ar_SA',
      alternateLocale: ['en_US'],
      siteName: platformNameAr,
      title: seo.meta_title_ar,
      description: seo.meta_description_ar,
      url: canonicalBase,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: seo.meta_title_ar,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: seo.meta_title_ar,
      description: seo.meta_description_ar,
      images: [ogImageUrl],
      ...(twitterHandle ? { site: twitterHandle, creator: twitterHandle } : {}),
    },
    icons: {
      icon: faviconUrl,
      shortcut: faviconUrl,
      apple: faviconUrl,
    },
    robots: {
      index: seo.robots_index,
      follow: seo.robots_index,
      googleBot: {
        index: seo.robots_index,
        follow: seo.robots_index,
      },
    },
    ...(seo.google_site_verification
      ? {
          verification: {
            google: seo.google_site_verification,
          },
        }
      : {}),
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>): React.JSX.Element {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased selection:bg-brand-primary-soft selection:text-brand-primary">
        {children}
      </body>
    </html>
  );
}
