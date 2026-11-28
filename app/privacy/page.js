import Link from 'next/link';
import { EvaloraWordmark } from '../EvaloraLogo';

export const metadata = {
  title: 'Privacy Policy',
  description: 'How EvaloraHub handles account data, saved application statuses, and email digests.',
};

export default function PrivacyPage() {
  return (
    <div className="page-shell">
      <div className="ambient-glow" aria-hidden="true" />
      <div className="pill-nav-wrap">
        <nav className="pill-nav">
          <Link href="/" className="brand-link">
            <EvaloraWordmark size={24} />
          </Link>
          <Link href="/" className="btn btn-sm">← Back to EvaloraHub</Link>
        </nav>
      </div>

      <main className="wrap legal-page">
        <p className="eyebrow">LEGAL</p>
        <h1>Privacy Policy</h1>
        <p className="legal-date">Last updated: November 28, 2026</p>

        <section>
          <h2>1. Information We Collect</h2>
          <p>
            You can explore all AI training &amp; evaluation projects on EvaloraHub without creating an account.
            When browsing signed out, application status marks are stored only in your browser&apos;s
            <code>localStorage</code> and never sent to our servers.
          </p>
          <p>If you choose to sign in (via Google OAuth or email/password), we store only:</p>
          <ul>
            <li>Your email address and basic profile display name/avatar provided by Supabase Auth or Google.</li>
            <li>Application statuses (<em>Applied</em> / <em>In process</em>) you explicitly save so they sync across devices.</li>
            <li>Your optional email alert preferences (daily/weekly frequency, country, role, and platform filters).</li>
          </ul>
        </section>

        <section>
          <h2>2. How We Use Your Data</h2>
          <ul>
            <li>To authenticate your account and sync saved application marks across devices.</li>
            <li>To send daily or weekly new-project email digests via Resend <strong>only</strong> when you opt in.</li>
            <li>To measure aggregated, cookie-free site traffic via Vercel Analytics.</li>
          </ul>
          <p>We never sell, rent, or share your email address with third-party marketers or recruiting agencies.</p>
        </section>

        <section>
          <h2>3. External Platforms &amp; Infrastructure</h2>
          <p>
            Listings link directly to external platforms (Mercor, Outlier, Alignerr, Welo, Lilt, micro1, OneForma,
            Meridial, etc.). Once you visit an external platform, that platform&apos;s privacy policy applies.
            EvaloraHub uses Supabase (auth &amp; database), Vercel (hosting &amp; analytics), and Resend (email digests).
          </p>
        </section>

        <section>
          <h2>4. Managing or Deleting Your Data</h2>
          <p>
            You can pause or adjust email alerts anytime from the inline alert card or the <strong>Alerts</strong> menu
            while signed in, and clear saved marks directly on the board.
          </p>
        </section>
      </main>
    </div>
  );
}
