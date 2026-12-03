export const metadata = {
  title: 'EvaloraHub Co-Pilot',
  description: 'Private 24/7 AI Operations Co-Pilot & Content Control Center',
  manifest: '/manifest-admin.json',
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'EvaloraHQ',
  },
};

export default function AdminLayout({ children }) {
  return children;
}
