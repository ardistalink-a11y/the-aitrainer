import Link from 'next/link';

export const metadata = {
  title: 'Privacy Policy — The AITrainer',
  description: 'How The AITrainer handles account data, application status marks, and daily email alerts.',
};

export default function PrivacyPage() {
  return (
    <div className="page-shell">
      <nav className="topbar">
        <div className="wrap topbar-inner">
          <Link href="/" className="brand-lockup">
            <span className="brand-mark" aria-hidden="true">AI</span>
            <span className="brand-word">The <span>AI</span>Trainer</span>
          </Link>
          <Link href="/" className="btn btn-sm">← Back to projects</Link>
        </div>
      </nav>

      <main className="wrap legal-page">
        <p className="eyebrow">Legal</p>
        <h1>Privacy Policy</h1>
        <p className="legal-date">Last updated: November 28, 2026</p>

        <section>
          <h2>1. Information We Collect</h2>
          <p>
            You can browse all AI training projects on The AITrainer without creating an account.
            When browsing signed out, any application statuses you mark are stored locally in your browser&apos;s
            <code>localStorage</code> and never sent to our servers.
          </p>
          <p>
            If you choose to sign in (via Google OAuth or email/password), we store only:
          </p>
          <ul>
            <li>Your email address and basic profile display name/avatar provided by Supabase Auth or Google.</li>
            <li>The application statuses (<em>Applied</em> / <em>In process</em>) you explicitly save so they sync across devices.</li>
            <li>Your optional daily email alert preferences (enabled state, country, role, and platform filters).</li>
          </ul>
        </section>

        <section>
          <h2>2. How We Use Your Data</h2>
          <ul>
            <li>To authenticate your account and sync your saved application marks across devices.</li>
            <li>To send daily new-project email digests via Resend <strong>only</strong> when you explicitly enable alerts.</li>
            <li>To measure aggregated, privacy-friendly site traffic via Vercel Analytics.</li>
          </ul>
          <p>We never sell, rent, or share your email address with third-party marketers or recruiting agencies.</p>
        </section>

        <section>
          <h2>3. Third-Party Services &amp; External Links</h2>
          <p>
            Project listings link directly to external platforms (such as Outlier, Mercor, Alignerr, Welo, Lilt,
            OneForma, etc.). Once you click through to an external site, that platform&apos;s privacy policy applies.
            Our infrastructure uses Supabase (authentication &amp; database), Vercel (hosting &amp; analytics),
            and Resend (transactional alert emails).
          </p>
        </section>

        <section>
          <h2>4. Managing or Deleting Your Data</h2>
          <p>
            You can pause or update email alerts anytime from the <strong>Alerts</strong> panel while signed in,
            or clear your application marks directly on the board. To request full deletion of your account and
            associated records, please contact us via the repository or support channel linked on the site.
          </p>
        </section>
      </main>
    </div>
  );
}
