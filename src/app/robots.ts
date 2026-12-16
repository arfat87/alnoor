import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://alnoorindia.in'
  ).replace(/\/+$/, '');

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/api', '/checkout', '/account', '/thank-you'],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
