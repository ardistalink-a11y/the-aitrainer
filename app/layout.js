import { Plus_Jakarta_Sans, Outfit, JetBrains_Mono } from 'next/font/google';
import { Analytics } from '@vercel/analytics/react';
import './globals.css';

const sans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

const display = Outfit({
  subsets: ['latin'],
  weight: ['400', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://evalorahub.vercel.app').replace(/\/+$/, '');

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'EvaloraHub — AI Evaluator & Data Training Projects',
    template: '%s — EvaloraHub',
  },
  description:
    'Learn · Explore · Grow. Real remote openings for AI evaluators, data annotators, RLHF trainers, and domain experts across 16+ platforms, refreshed daily with AI industry news.',
  keywords: [
    'EvaloraHub',
    'AI evaluator jobs',
    'AI trainer jobs',
    'RLHF projects',
    'data annotation jobs',
    'remote AI work',
    'Mercor',
    'Outlier',
    'Alignerr',
    'micro1',
    'Welo',
    'OneForma',
  ],
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: SITE_URL,
    siteName: 'EvaloraHub',
    title: 'EvaloraHub — AI Evaluator & Data Training Projects',
    description:
      'Real remote openings for AI evaluators, data annotators, and AI trainers across 16+ platforms, refreshed daily.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EvaloraHub — AI Evaluator & Data Training Projects',
    description:
      'Real remote openings for AI evaluators, data annotators, and AI trainers across 16+ platforms, refreshed daily.',
  },
};

export const viewport = {
  themeColor: '#F6F1E7',
  colorScheme: 'light',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${sans.variable} ${display.variable} ${mono.variable}`}>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
