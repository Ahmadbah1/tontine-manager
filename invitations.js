const SUPABASE_URL = process.env.SUPABASE_URL ?? ''
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
const ANON_KEY = process.env.SUPABASE_PUBLISHABLE_KEY ?? ''

function adminHeaders() {
  return {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    'Content-Type': 'application/json',
  }
}

/** Adresse technique d'un membre, ou null si le code n'est pas encore attribué. */
export function emailForCode(memberCode) {
  const slug = String(memberCode ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
  return slug ? `membre.${slug}@membres.tontine-cm.local` : null
}

/**
 * L'adresse technique d'un membre invité.
 *
 * Supabase Auth impose une adresse email comme identifiant. Les membres n'en
 * ont pas : on leur en fabrique une, interne, à partir de leur code. Elle ne
 * sert qu'à l'authentification et n'est jamais utilisée pour envoyer quoi que
 * ce soit. Le membre se connecte avec son téléphone ou son code.
 */
export function syntheticEmail(memberCode) {
  const slug = String(memberCode ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
  return `membre.${slug}@membres.tontine-cm.local`
}

/** Vrai si la valeur ressemble à une adresse email. */
export function looksLikeEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value ?? '').trim())
}

/** Détails publics d'une invitation (via la RPC destinée aux visiteurs). */
export async function getInvitationDetails(token) {
  if (!token) return null
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/invitation_details`, {
      method: 'POST',
      headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_token: token }),
      cache: 'no-store',
    })
    if (!res.ok) return null
    const rows = await res.json()
    return Array.isArray(rows) ? rows[0] ?? null : null
  } catch {
    return null
  }
}

/** Détails complets, réservés au serveur (contient l'identifiant du membre). */
export async function getInvitationAdmin(token) {
  const res = await fetch(
    `${SUPABASE_URL}/rest/v1/invitations?select=id,tontine_id,member_id,expires_at,accepted_at,revoked_at,members!invitations_member_id_fkey(full_name,member_code,user_id,email)&token=eq.${encodeURIComponent(token)}`,
    { headers: adminHeaders(), cache: 'no-store' }
  )
  if (!res.ok) return null
  const rows = await res.json()
  return Array.isArray(rows) ? rows[0] ?? null : null
}

/** Traduit un identifiant de connexion (téléphone, code membre ou email) en adresse. */
export async function resolveLogin(identifier) {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/resolve_login_identifier`, {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({ p_identifier: identifier }),
      cache: 'no-store',
    })
    if (!res.ok) return null
    const rows = await res.json()
    const row = Array.isArray(rows) ? rows[0] : null
    return row?.email ? row : null
  } catch {
    return null
  }
}

/** Lie le compte auth au membre et consomme l'invitation. */
export async function acceptInvitation(token, userId, email) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/accept_invitation`, {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify({ p_token: token, p_user_id: userId, p_email: email }),
    cache: 'no-store',
  })
  const text = await res.text()
  if (!res.ok) {
    let message = `HTTP ${res.status}`
    try {
      message = JSON.parse(text)?.message ?? message
    } catch {}
    throw new Error(message)
  }
  return true
}
