import './globals.css';

export const metadata = {
  title: 'TontineManager CM — Gérez vos tontines au Cameroun',
  description: 'Plateforme moderne de gestion des tontines, cotisations et épargnes collectives au Cameroun.',
  applicationName: 'TontineManager CM',
};

export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#0284c7' };

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
