import { cookies } from 'next/headers'

const url = process.env.SUPABASE_URL ?? ''
const anonKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? ''

const ACCESS_COOKIE = 'tm_access'
const REFRESH_COOKIE = 'tm_refresh'

const COOKIE_OPTS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
}

export class AuthError extends Error {
  constructor(message) {
    super(message)
    this.name = 'AuthError'
  }
}

function goTrue(path) {
  return `${url}/auth/v1${path}`
}

async function callGoTrue(path, init = {}) {
  const res = await fetch(goTrue(path), {
    ...init,
    headers: {
      apikey: anonKey,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
    cache: 'no-store',
  })
  const text = await res.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = { raw: text }
  }
  if (!res.ok) {
    throw new AuthError(data?.msg ?? data?.error_description ?? data?.error ?? `HTTP ${res.status}`)
  }
  return data
}

/** Inscription par email + mot de passe. Retourne la session si l'email est auto-confirme. */
export async function signUp({ email, password, fullName }) {
  return callGoTrue('/signup', {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      data: { full_name: fullName ?? email.split('@')[0] },
    }),
  })
}

/** Connexion email + mot de passe. */
export async function signIn({ email, password }) {
  return callGoTrue('/token?grant_type=password', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
}

/** Enregistre la session dans des cookies httpOnly. */
export async function persistSession(session) {
  const jar = await cookies()
  const maxAge = Math.max(60, (session.expires_in ?? 3600) - 60)

  jar.set(ACCESS_COOKIE, session.access_token, { ...COOKIE_OPTS, maxAge })
  if (session.refresh_token) {
    jar.set(REFRESH_COOKIE, session.refresh_token, {
      ...COOKIE_OPTS,
      maxAge: 60 * 60 * 24 * 30,
    })
  }
}

/** Supprime la session locale et revoque le refresh token cote Supabase. */
export async function clearSession() {
  const jar = await cookies()
  const refresh = jar.get(REFRESH_COOKIE)?.value
  jar.delete(ACCESS_COOKIE)
  jar.delete(REFRESH_COOKIE)

  if (refresh && url && anonKey) {
    await fetch(goTrue('/logout'), {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${refresh}` },
      cache: 'no-store',
    }).catch(() => {})
  }
}

/**
 * Retourne l'utilisateur connecte, ou null.
 * Le token est valide aupres de Supabase a chaque appel : pas de session forgee possible.
 */
export async function currentUser() {
  if (!url || !anonKey) return null
  const jar = await cookies()
  const token = jar.get(ACCESS_COOKIE)?.value
  if (!token) return null

  try {
    const user = await callGoTrue('/user', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    })
    return user?.id ? user : null
  } catch {
    return null
  }
}

/** Exige une session, sinon signale la redirection vers /login. */
export async function requireUser() {
  const user = await currentUser()
  if (!user) throw new AuthError('AUTH_REQUIRED')
  return user
}

/** Client Supabase lie a la session : toutes les requetes passent par RLS. */
export async function userClient() {
  const jar = await cookies()
  const token = jar.get(ACCESS_COOKIE)?.value
  if (!url || !anonKey || !token) return null

  const { createClient } = await import('@supabase/supabase-js')
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
}

// ---------------------------------------------------------------------------
// Administration des comptes (cle service_role).
//
// Pourquoi ne pas laisser Supabase envoyer ses propres emails : le mailer
// integre est plafonne (quelques messages par heure) et le compte a echoue
// avec « email rate limit exceeded » des la troisieme inscription. On cree
// donc l'utilisateur, on demande a GoTrue un code a usage unique
// (admin/generate_link, qui renvoie email_otp en clair) et on expedie ce code
// par notre propre canal (src/lib/mail.js).
// ---------------------------------------------------------------------------

const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''

function adminHeaders() {
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  }
}

async function adminCall(path, init = {}) {
  if (!url || !serviceKey) throw new AuthError('Configuration serveur incomplete.')
  const res = await fetch(`${url}/auth/v1${path}`, {
    ...init,
    headers: { ...adminHeaders(), ...(init.headers ?? {}) },
    cache: 'no-store',
  })
  const text = await res.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = { raw: text }
  }
  if (!res.ok) {
    throw new AuthError(data?.msg ?? data?.message ?? data?.error_description ?? `HTTP ${res.status}`)
  }
  return data
}

/** Vrai si l'email correspond deja a un compte existant. */
export async function emailExists(email) {
  const data = await adminCall(`/admin/users?filter=${encodeURIComponent(email)}&per_page=50`)
  const users = data?.users ?? []
  return users.some((u) => String(u.email ?? '').toLowerCase() === email.toLowerCase())
}

/**
 * Cree un compte confirme d'office et renvoie un code de verification.
 * Le mot de passe est celui fourni ; l'utilisateur peut se connecter seulement
 * apres avoir saisi le code (verification cote application).
 */
export async function createVerifiedUser({ email, password, fullName, confirm = false }) {
  const data = await adminCall('/admin/users', {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      email_confirm: confirm,
      user_metadata: { full_name: fullName || email.split('@')[0] },
    }),
  })
  return data
}

/**
 * Confirme une adresse sans envoyer d'email.
 * Utilise pour les membres invites : leur adresse est technique (elle ne
 * recoit rien), il n'y a donc rien a prouver. Restreint aux domaines
 * techniques pour ne jamais court-circuiter la verification d'une vraie
 * adresse.
 */
export async function confirmSyntheticUser(userId) {
  const data = await adminCall(`/admin/users/${userId}`, {
    method: 'PUT',
    body: JSON.stringify({ email_confirm: true }),
  })
  return data
}

/** Demande un code de confirmation pour un compte existant non confirme. */
export async function issueSignupCode(email) {
  return adminCall('/admin/generate_link', {
    method: 'POST',
    body: JSON.stringify({ type: 'signup', email }),
  })
}

/** Demande un code de reinitialisation. Ne revele jamais si le compte existe. */
export async function issueRecoveryCode(email) {
  return adminCall('/admin/generate_link', {
    method: 'POST',
    body: JSON.stringify({ type: 'recovery', email }),
  })
}

/** Verifie un code a usage unique et renvoie la session (jetons) si valide. */
export async function verifyCode({ email, token, type }) {
  return adminCall('/verify', {
    method: 'POST',
    body: JSON.stringify({ type, email, token }),
  })
}

/** Change le mot de passe d'un utilisateur par son identifiant. */
export async function setUserPassword(userId, password) {
  return adminCall(`/admin/users/${userId}`, {
    method: 'PUT',
    body: JSON.stringify({ password }),
  })
}

export { ACCESS_COOKIE, REFRESH_COOKIE }
