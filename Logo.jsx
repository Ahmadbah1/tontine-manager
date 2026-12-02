import Link from 'next/link'

/**
 * Logo de l'application. Cliquer dessus ramène à l'accueil.
 *
 * `size` est la hauteur affichée en pixels ; la largeur suit le ratio du fichier
 * (870 × 260). Le logo est volontairement un lien vers `/` sur toutes les pages,
 * y compris la page de connexion : sans session, `/` redirige proprement vers
 * `/login`, ce qui évite une page blanche.
 */
export default function Logo({ size = 44, href = '/', withText = false, className = '' }) {
  const width = Math.round((size * 870) / 260)

  return (
    <Link
      href={href}
      aria-label="Tontine Manager — retour à l'accueil"
      title="Retour à l'accueil"
      className={`group inline-flex items-center gap-3 rounded-lg transition hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.png"
        alt="Tontine Manager"
        width={width}
        height={size}
        style={{ height: size, width: 'auto' }}
        className="block select-none"
        draggable={false}
      />
      {withText && (
        <span className="text-sm font-semibold text-gray-700 group-hover:text-gray-900">
          Accueil
        </span>
      )}
    </Link>
  )
}
