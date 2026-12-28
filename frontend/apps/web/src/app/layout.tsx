import type { Metadata } from 'next';
import './globals.css';
import { fetchPublicSite, resolveBrandFavicon } from '../lib/public-site';

export async function generateMetadata(): Promise<Metadata> {
  const site = await fetchPublicSite();
  const faviconUrl = resolveBrandFavicon(site);
  return {
    title:
      site.cms.seo.ar.title ||
      `${site.branding.ar.platform_name} | منظومة المبيعات والمخزون ونقاط البيع والمحاسبة`,
    description: site.cms.seo.ar.description || site.branding.ar.tagline,
    ...(faviconUrl
      ? {
          icons: {
            icon: faviconUrl,
            shortcut: faviconUrl,
            apple: faviconUrl,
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
