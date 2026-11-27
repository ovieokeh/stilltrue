import type { Metadata, Viewport } from 'next';
import { Inter, Newsreader } from 'next/font/google';
import type { ReactNode } from 'react';
import { ServiceWorker } from '@/components/site/ServiceWorker';
import { installCaptureScript } from '@/lib/install';
import { UpdateBanner } from '@/components/site/UpdateBanner';
import { themeInitScript } from '@/lib/theme';
import '@/styles/tokens.css';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const newsreader = Newsreader({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  axes: ['opsz'],
  variable: '--font-newsreader',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'StillTrue',
  description: 'Find the belief that keeps you stuck, and test whether it’s still true.',
  // Added to the iPhone home screen, it opens full screen under the name StillTrue.
  appleWebApp: { capable: true, title: 'StillTrue', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  // Draw edge to edge, so the installed iPhone app reports its notch and home-indicator areas
  // (env(safe-area-inset-*)). Elements pinned to an edge pad for them.
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ede8dd' },
    { media: '(prefers-color-scheme: dark)', color: '#141311' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${newsreader.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        <script dangerouslySetInnerHTML={{ __html: installCaptureScript }} />
      </head>
      <body>
        {children}
        <ServiceWorker />
        <UpdateBanner />
      </body>
    </html>
  );
}
