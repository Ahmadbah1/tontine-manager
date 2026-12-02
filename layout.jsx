import './globals.css'
import { getLocale, getTheme, localeMeta } from '@/lib/prefs'

export const metadata = {
  title: 'TontineManager CM — Gérez vos tontines au Cameroun',
  description:
    'Répertoriez, agencez et modélisez vos tontines et cotisations. Rappels automatiques, suivi des tours et des paiements. Conçu pour le marché camerounais.',
  icons: {
    icon: '/icon.png',
    shortcut: '/icon.png',
    apple: '/apple-icon.png',
  },
  openGraph: {
    title: 'TontineManager CM',
    description: 'Gestion de tontines et de cotisations au Cameroun.',
    images: ['/logo.png'],
  },
  // Adresse publique : lue à l'exécution pour ne pas figer un domaine.
  metadataBase: new URL(process.env.APP_URL || 'http://localhost:3000'),
}

// Le thème « système » est résolu côté client : ce script évite le flash blanc.
const THEME_SCRIPT = `
(function () {
  try {
    var stored = document.documentElement.getAttribute('data-theme');
    var dark = stored === 'dark';
    if (!stored || stored === 'system') {
      dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    if (dark) document.documentElement.classList.add('dark');
  } catch (e) {}
})();
`

export default async function RootLayout({ children }) {
  const locale = await getLocale()
  const theme = await getTheme()
  const meta = localeMeta(locale)

  return (
    <html
      lang={meta.htmlLang}
      className={theme === 'dark' ? 'dark' : undefined}
      data-theme={theme}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  )
}
