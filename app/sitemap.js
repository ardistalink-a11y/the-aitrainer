const BASE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://theaitrainer.vercel.app').replace(/\/+$/, '');

export default function sitemap() {
  const now = new Date();
  return [
    { url: BASE, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${BASE}/?tab=news`, lastModified: now, changeFrequency: 'hourly', priority: 0.8 },
    { url: `${BASE}/?tab=faq`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${BASE}/privacy`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${BASE}/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
  ];
}
