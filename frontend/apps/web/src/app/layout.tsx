import type { Metadata } from 'next';
import './globals.css';
import { fetchPublicSite } from '../lib/public-site';

export async function generateMetadata(): Promise<Metadata> {
  const site = await fetchPublicSite();
  return {
    title: site.cms.seo.ar.title || `${site.branding.ar.platform_name} — Cloud Accounting & POS`,
    description: site.cms.seo.ar.description || site.branding.ar.tagline,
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
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
