import type { Metadata } from 'next';
import '@/styles/tokens.css';
import '@/styles/fonts.css';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: {
    default: 'ALNOOR — Pakistani-Style Suits, Khaddar, Chiffon & Lawn | Made in India',
    template: '%s | ALNOOR India',
  },
  description:
    'Light, grace and a little drama. Shop Pakistani-style khaddar, chiffon, Swiss lawn, kurti sets and winter shawls — designed in the Pakistani style, made in India, delivered pan-India with COD & UPI.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link
          rel="preload"
          href="/fonts/playfair-display-latin.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/5.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/12.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
