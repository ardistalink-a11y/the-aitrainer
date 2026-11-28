import ProjectList from './ProjectList';

export default function Home() {
  const reportUrl = process.env.NEXT_PUBLIC_REPORT_URL;

  return (
    <div className="page-shell">
      <div className="ambient-glow" aria-hidden="true" />
      <ProjectList />
      <footer className="wrap foot">
        <div className="foot-inner">
          <p>
            <strong>The AITrainer</strong> aggregates publicly listed AI training opportunities. Not
            affiliated with any listed platform; all applications happen directly on each platform.
          </p>
          {reportUrl ? (
            <a className="foot-link" href={reportUrl} target="_blank" rel="noopener noreferrer">
              Report a broken link ↗
            </a>
          ) : null}
        </div>
      </footer>
    </div>
  );
}
