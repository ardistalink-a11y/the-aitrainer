const BASE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://evalorahub.vercel.app').replace(/\/+$/, '');

export default function robots() {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/api/admin'],
    },
    sitemap: `${BASE}/sitemap.xml`,
  };
}
