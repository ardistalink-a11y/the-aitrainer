import Link from 'next/link';
import { EvaloraWordmark } from '../EvaloraLogo';

export const metadata = {
  title: 'Terms of Service',
  description: 'Terms of use for the EvaloraHub AI evaluator and data training directory.',
};

export default function TermsPage() {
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
        <h1>Terms of Service</h1>
        <p className="legal-date">Last updated: November 28, 2026</p>

        <section>
          <h2>1. Independent Directory</h2>
          <p>
            EvaloraHub (<em>Learn · Explore · Grow</em>) is an independent aggregator collecting publicly listed AI
            evaluation, RLHF, data annotation, and domain-expert roles from third-party platforms. We are not
            affiliated with or endorsed by any listed platform.
          </p>
        </section>

        <section>
          <h2>2. Listing Accuracy</h2>
          <p>
            Listings are refreshed automatically each day. Compensation, country eligibility, and availability can
            change at any time on the source platform. Always verify exact details directly on the original platform
            before applying.
          </p>
        </section>

        <section>
          <h2>3. Accounts &amp; Email Digests</h2>
          <p>
            You may pause or customize your daily or weekly email alerts at any time. We reserve the right to restrict
            automated abuse or unauthorized scraping of user data.
          </p>
        </section>

        <section>
          <h2>4. Limitation of Liability</h2>
          <p>
            EvaloraHub is provided &ldquo;as is&rdquo; without warranties of any kind. We are not responsible for
            application outcomes, payment terms, or policies on external platforms.
          </p>
        </section>
      </main>
    </div>
  );
}
