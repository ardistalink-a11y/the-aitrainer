import Link from 'next/link';
import ProjectList from './ProjectList';
import { EvaloraWordmark } from './EvaloraLogo';

export default function Home() {
  const reportUrl = process.env.NEXT_PUBLIC_REPORT_URL;

  return (
    <div className="page-shell">
      <div className="ambient-glow" aria-hidden="true" />
      <ProjectList />
      <footer className="wrap foot">
        <div className="foot-inner">
          <div className="foot-brand">
            <EvaloraWordmark size={28} showTagline />
            <p>
              Independent directory aggregating publicly listed AI evaluation &amp; training projects worldwide.
              Not affiliated with any listed platform.
            </p>
          </div>
          <div className="foot-links">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            {reportUrl ? (
              <a href={reportUrl} target="_blank" rel="noopener noreferrer">
                Report broken link ↗
              </a>
            ) : null}
          </div>
        </div>
      </footer>
    </div>
  );
}
