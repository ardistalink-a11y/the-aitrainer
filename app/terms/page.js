import Link from 'next/link';

export const metadata = {
  title: 'Terms of Service — The AITrainer',
  description: 'Terms of use for The AITrainer AI training project directory.',
};

export default function TermsPage() {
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
        <h1>Terms of Service</h1>
        <p className="legal-date">Last updated: November 28, 2026</p>

        <section>
          <h2>1. Directory Purpose</h2>
          <p>
            The AITrainer is an independent aggregator that collects publicly listed AI training, RLHF, data
            annotation, and domain-expert opportunities from third-party platforms. We are not affiliated with,
            endorsed by, or acting on behalf of any listed platform.
          </p>
        </section>

        <section>
          <h2>2. Accuracy &amp; Availability</h2>
          <p>
            Listings are refreshed automatically on a daily schedule. Pay rates, country eligibility, and open
            status may change at any time on the source platform. Always confirm full project details directly
            on the original platform before applying.
          </p>
        </section>

        <section>
          <h2>3. User Accounts &amp; Email Alerts</h2>
          <p>
            You are responsible for maintaining access to your account. Email digests are provided on a best-effort
            basis and can be paused or modified at any time. We reserve the right to suspend accounts that abuse
            the service or attempt automated scraping of user data.
          </p>
        </section>

        <section>
          <h2>4. Limitation of Liability</h2>
          <p>
            The service is provided &ldquo;as is&rdquo; without warranties of any kind. The AITrainer is not
            responsible for hiring outcomes, payment disputes, or policies on third-party platforms.
          </p>
        </section>
      </main>
    </div>
  );
}
