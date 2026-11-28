export function EvaloraMark({ size = 28 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="evalora-grad-a" x1="8" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0ea5e9" />
          <stop offset="52%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
        <linearGradient id="evalora-grad-b" x1="6" y1="42" x2="56" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      {/* Stylized bold E body */}
      <path
        d="M23 13h22.5c1.5 0 2.5 1.5 1.9 2.9l-2.6 6.1H28.5c-2.6 0-4.7 2.1-4.7 4.7v2.3h16.4l-2.7 7H23.8v5.5c0 1.4 1.1 2.5 2.5 2.5h19.2l3.1 7H24.5C17.6 51 13 46.2 13 39.2V23.5C13 17.7 17.4 13 23 13Z"
        fill="url(#evalora-grad-a)"
      />
      {/* Orbital swoosh ring */}
      <path
        d="M11.5 34.5C6.2 41.2 8.8 49.4 18.8 48.2C30.4 46.8 45.6 38.4 51.8 29.2C54.6 25.1 53.7 21.1 49.4 19.8"
        stroke="url(#evalora-grad-b)"
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      {/* 4-point sparkle star */}
      <path
        d="M52.5 4L54.3 9.7L60 11.5L54.3 13.3L52.5 19L50.7 13.3L45 11.5L50.7 9.7L52.5 4Z"
        fill="#6366f1"
      />
    </svg>
  );
}

export function EvaloraWordmark({ size = 26, showTagline = false }) {
  return (
    <span className="evalora-brand">
      <EvaloraMark size={size} />
      <span className="evalora-text">
        <span className="evalora-name">
          Evalora<span>Hub</span>
        </span>
        {showTagline ? <span className="evalora-tag">Learn · Explore · Grow</span> : null}
      </span>
    </span>
  );
}
