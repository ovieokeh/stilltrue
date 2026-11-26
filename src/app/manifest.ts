import type { MetadataRoute } from 'next';

/**
 * Lets people add StillTrue to the home screen, where it opens like an app.
 * On iPhone that also exempts the map from Safari clearing site data after a week away.
 * Icons are rendered from icon.svg (full-bleed, and a padded "maskable" one for Android).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'StillTrue',
    short_name: 'StillTrue',
    description: 'Find the belief that keeps you stuck, and test whether it’s still true.',
    start_url: '/map',
    scope: '/',
    display: 'standalone',
    background_color: '#141311',
    theme_color: '#ede8dd',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
