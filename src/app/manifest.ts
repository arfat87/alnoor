import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ALNOOR — Pakistani-Style Suits | Made in India',
    short_name: 'ALNOOR',
    description:
      'Light, grace and a little drama. Shop Pakistani-style khaddar, chiffon, Swiss lawn, kurti sets and winter shawls — made in India.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#FAF4EA',
    theme_color: '#5B1A2B',
    orientation: 'portrait-primary',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
