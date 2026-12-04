export const metadata = {
  title: 'EvaloraHub Studio · Co-Pilot',
  description: 'Editorial Content Studio & Private 24/7 Co-Pilot for EvaloraHub & Elora',
  manifest: '/manifest-admin.json',
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'EvaloraStudio',
  },
};

export default function AdminLayout({ children }) {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link
        href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Outfit:wght@400;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        rel="stylesheet"
      />
      <style>{`
        .eh-studio * { box-sizing: border-box; }
        .eh-studio button { transition: transform 0.14s ease, background-color 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease; }
        .eh-studio button:hover:not(:disabled) { transform: translateY(-1px); }
        .eh-studio button:active:not(:disabled) { transform: translateY(0px) scale(0.985); }
        .eh-studio button:disabled { opacity: 0.55; cursor: not-allowed !important; }
        .eh-card { transition: box-shadow 0.2s ease, border-color 0.2s ease; }
        .eh-card:hover { border-color: #d6c8b4; box-shadow: 0 12px 32px rgba(24, 32, 29, 0.06); }
        @keyframes ehFadeIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        .eh-fade { animation: ehFadeIn 0.22s ease-out; }
      `}</style>
      {children}
    </>
  );
}
