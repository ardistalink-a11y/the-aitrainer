export function EvaloraMark({ size = 28, color = 'currentColor' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect x="12" y="16" width="84" height="18" rx="9" fill={color} />
      <rect x="12" y="51" width="60" height="18" rx="9" fill={color} />
      <rect x="12" y="86" width="84" height="18" rx="9" fill={color} />
      <circle cx="96" cy="60" r="11" fill={color} />
    </svg>
  );
}

export function EvaloraWordmark({ size = 26, showTagline = false }) {
  return (
    <span className="evalora-brand">
      <EvaloraMark size={size} />
      <span className="evalora-text">
        <span className="evalora-name">
          <strong>evalora</strong><span>hub</span>
        </span>
        {showTagline ? <span className="evalora-tag">Remote AI &amp; Human Work</span> : null}
      </span>
    </span>
  );
}
