import { createClient } from '@supabase/supabase-js'
import { userClient } from './auth'

const url = process.env.SUPABASE_URL ?? ''
const anonKey = process.env.SUPABASE_PUBLISHABLE_KEY ?? ''
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''

export const isConfigured = Boolean(url && anonKey)

/** Client d'administration : reserve aux taches systeme (Vault, rappels automatiques). */
export const supabaseAdmin =
  url && serviceKey
    ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : null

/** Client public, sans session : ne voit rien tant que RLS est active. */
export const supabaseAnon = isConfigured
  ? createClient(url, anonKey, { auth: { persistSession: false } })
  : null

const EMPTY = {
  configured: false,
  authenticated: false,
  profile: null,
  tontines: [],
  members: [],
  rounds: [],
  contributions: [],
  notifications: [],
}

/**
 * Charge uniquement ce que l'utilisateur connecte a le droit de voir.
 * Toutes les requetes passent par le client de session : RLS filtre les lignes.
 * Aucune donnee n'est lue avec la cle service_role ici.
 */
export async function loadDashboard() {
  const client = await userClient()

  if (!client) {
    return { ...EMPTY, configured: isConfigured }
  }

  // Profil du membre lie au compte. Cree a la volee s'il n'existe pas encore
  // (premier login d'un utilisateur deja present dans les membres).
  let profile = null
  try {
    const { data: existing } = await client
      .from('members')
      .select('*')
      .maybeSingle()

    if (existing) {
      profile = existing
    } else {
      const { data: authUser } = await client.auth.getUser()
      if (authUser?.user?.email) {
        // Le profil peut deja exister pour cet email (membre ajoute par un organisateur).
        const { data: byEmail } = await client
          .from('members')
          .select('*')
          .eq('email', authUser.user.email)
          .maybeSingle()

        if (byEmail) {
          const { data: linked } = await client
            .from('members')
            .update({ user_id: authUser.user.id })
            .eq('id', byEmail.id)
            .select()
            .maybeSingle()
          profile = linked ?? byEmail
        } else {
          const { data: created } = await client
            .from('members')
            .insert({
              user_id: authUser.user.id,
              email: authUser.user.email,
              full_name: authUser.user.user_metadata?.full_name ?? authUser.user.email.split('@')[0],
              role: 'member',
            })
            .select()
            .maybeSingle()
          profile = created ?? null
        }
      }
    }
  } catch {
    profile = null
  }

  const [tontines, members, rounds, contributions, notifications] = await Promise.all([
    client.from('tontines').select('*').order('created_at', { ascending: false }),
    client.from('members').select('*').order('full_name'),
    client.from('tontine_rounds').select('*').order('round_number'),
    client.from('contributions').select('*').order('payment_date', { ascending: false }),
    client.from('notifications').select('*').order('scheduled_at', { ascending: false }),
  ])

  return {
    configured: true,
    authenticated: true,
    profile,
    tontines: tontines.data ?? [],
    members: members.data ?? [],
    rounds: rounds.data ?? [],
    contributions: contributions.data ?? [],
    notifications: notifications.data ?? [],
  }
}

export { EMPTY }
