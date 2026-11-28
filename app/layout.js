import { Inter, Space_Grotesk } from 'next/font/google';
import { Analytics } from '@vercel/analytics/react';
import './globals.css';

const sans = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const display = Space_Grotesk({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://theaitrainer.vercel.app').replace(/\/+$/, '');

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'The AITrainer — Global AI Training & RLHF Projects',
    template: '%s — The AITrainer',
  },
  description:
    'Minimalist global directory of open AI training, RLHF, data annotation, and domain-expert projects across 16+ platforms, updated daily with industry news and email digests.',
  keywords: [
    'AI trainer jobs',
    'RLHF projects',
    'remote AI training',
    'data annotation jobs',
    'Outlier',
    'Mercor',
    'Alignerr',
    'Welo',
    'OneForma',
    'micro1',
  ],
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: SITE_URL,
    siteName: 'The AITrainer',
    title: 'The AITrainer — Global AI Training & RLHF Projects',
    description:
      'Discover open AI training, RLHF, coding, and domain-expert projects across 16+ platforms in one minimalist directory.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'The AITrainer — Global AI Training & RLHF Projects',
    description:
      'Discover open AI training, RLHF, coding, and domain-expert projects across 16+ platforms in one minimalist directory.',
  },
};

export const viewport = {
  themeColor: '#09090b',
  colorScheme: 'dark',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable}`}>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
