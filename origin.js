/**
 * Origine publique d'une requête.
 *
 * Pourquoi ce module : `request.url` contient l'adresse vue par le serveur
 * (souvent `http://localhost:3000` ou une adresse interne de la plateforme).
 * Rediriger vers cette adresse casse le navigateur : il reçoit une URL qu'il ne
 * peut pas joindre. On reconstruit donc l'origine telle que le client l'a
 * demandée, dans cet ordre de priorité :
 *
 *   1. APP_URL (variable d'environnement) — valeur fixe, explicite, recommandée
 *      en production. C'est elle qui garantit des liens de confirmation et
 *      d'invitation corrects dans les emails.
 *   2. Les en-têtes `x-forwarded-host` / `x-forwarded-proto` posés par le proxy.
 *   3. L'en-tête `host` de la requête.
 *   4. L'URL interne, en dernier recours.
 */

function first(value) {
  return String(value ?? '')
    .split(',')[0]
    .trim()
}

/** Origine absolue (protocole + hôte) à utiliser pour construire des liens. */
export function originOf(request) {
  const fixed = first(process.env.APP_URL)
  if (fixed) return fixed.replace(/\/+$/, '')

  const headers = request?.headers
  const host = first(headers?.get('x-forwarded-host')) || first(headers?.get('host'))
  if (!host) return new URL(request.url).origin

  const proto =
    first(headers?.get('x-forwarded-proto')) ||
    (process.env.NODE_ENV === 'production' ? 'https' : 'http')

  return `${proto}://${host}`
}

/** Construit une URL absolue vers une route de l'application. */
export function urlFor(request, path) {
  const target = String(path ?? '/')
  return new URL(target.startsWith('/') ? target : `/${target}`, originOf(request))
}
