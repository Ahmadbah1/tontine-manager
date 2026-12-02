// Coffre de secrets (Supabase Vault) — RÔLE DEVENU FACULTATIF.
//
// HISTORIQUE
// La première version de ce projet stockait les clés (Resend, Gmail) dans
// Supabase Vault et n'avait aucun autre moyen de les lire. Cela rendait le
// dépôt incapable de tourner seul : sans base pré-remplie, aucun email ne
// partait, donc aucun compte ne s'activait.
//
// AUJOURD'HUI
// Les secrets vivent dans les variables d'environnement de l'hébergeur
// (Vercel → Settings → Environment Variables). Ce module reste présent pour
// deux usages :
//   · `getSecret` : repli facultatif si la variable d'environnement manque ;
//   · `/api/vault` : page de diagnostic réservée aux administrateurs.
//
// Rien ici n'est requis au démarrage : si Vault n'existe pas, les fonctions
// renvoient poliment `null` au lieu de faire échouer une requête.

const cache = globalThis.__vaultCache ?? {}
globalThis.__vaultCache = cache

const BOOTSTRAP_URL = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const BOOTSTRAP_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY ?? ''

/** Vault est-il seulement joignable ? */
export function vaultAvailable() {
  return Boolean(BOOTSTRAP_URL && BOOTSTRAP_SERVICE_KEY)
}

class VaultError extends Error {
  constructor(message) {
    super(message)
    this.name = 'VaultError'
  }
}

function rpc(fn, body = {}) {
  if (!vaultAvailable()) {
    throw new VaultError(
      'Coffre indisponible : SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY ne sont pas définis.'
    )
  }
  return fetch(`${BOOTSTRAP_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: BOOTSTRAP_SERVICE_KEY,
      Authorization: `Bearer ${BOOTSTRAP_SERVICE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  }).then(async (res) => {
    const text = await res.text()
    if (!res.ok) {
      throw new VaultError(`Vault RPC ${fn} a échoué (${res.status}) : ${text}`)
    }
    return text ? JSON.parse(text) : null
  })
}

/**
 * Lit un secret. Ne lève jamais : renvoie `null` si le coffre est absent ou
 * vide, pour que l'appelant puisse simplement utiliser sa variable
 * d'environnement.
 */
async function getSecret(name) {
  if (name in cache) return cache[name]
  if (!vaultAvailable()) return null

  try {
    const value = await rpc('get_app_secret', { secret_name: name })
    cache[name] = value ?? null
    return cache[name]
  } catch {
    return null
  }
}

async function getSecretOr(name, fallback) {
  const value = await getSecret(name)
  return value ?? fallback
}

async function setSecret(name, value, description) {
  const id = await rpc('set_app_secret', {
    secret_name: name,
    secret_value: value,
    secret_description: description ?? name,
  })
  cache[name] = value
  return id
}

async function deleteSecret(name) {
  const deleted = await rpc('delete_app_secret', { secret_name: name })
  delete cache[name]
  return deleted
}

async function listSecrets() {
  return rpc('list_app_secrets')
}

function clearSecretCache() {
  for (const key of Object.keys(cache)) delete cache[key]
}

async function vaultHealth() {
  if (!vaultAvailable()) {
    return { ok: false, secrets: 0, error: 'variables Supabase absentes' }
  }
  try {
    const secrets = await listSecrets()
    return { ok: true, secrets: secrets.length }
  } catch (error) {
    return { ok: false, secrets: 0, error: error.message }
  }
}

export {
  VaultError,
  clearSecretCache,
  deleteSecret,
  getSecret,
  getSecretOr,
  listSecrets,
  setSecret,
  vaultHealth,
}
