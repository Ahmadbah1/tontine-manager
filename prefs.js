import { cookies } from 'next/headers'
import { DEFAULT_LOCALE, LOCALES, translator } from './i18n'

export const LOCALE_COOKIE = 'tm_locale'
export const THEME_COOKIE = 'tm_theme'

const LOCALE_CODES = LOCALES.map((l) => l.code)

/** Langue négociée une fois pour toutes côté serveur (cookie puis en-tête). */
export function normalizeLocale(value) {
  const raw = String(value ?? '').toLowerCase()
  if (LOCALE_CODES.includes(raw)) return raw
  // « en-GB », « fr-CA », « pcm »…
  const base = raw.split('-')[0]
  if (LOCALE_CODES.includes(base)) return base
  return null
}

export async function getLocale() {
  const jar = await cookies()
  const fromCookie = normalizeLocale(jar.get(LOCALE_COOKIE)?.value)
  return fromCookie ?? DEFAULT_LOCALE
}

/** Traducteur prêt à l'emploi pour les composants serveur. */
export async function getT() {
  const locale = await getLocale()
  return { locale, t: translator(locale) }
}

export async function getTheme() {
  const jar = await cookies()
  const value = jar.get(THEME_COOKIE)?.value
  return value === 'dark' || value === 'light' ? value : 'system'
}

export function localeMeta(locale) {
  return LOCALES.find((l) => l.code === locale) ?? LOCALES[0]
}
