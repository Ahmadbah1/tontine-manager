// Fonction Edge Supabase — envoi des rappels de cotisation planifiés.
//
// Déploiement
// -----------
//   supabase functions deploy send-reminders
//   supabase secrets set RESEND_API_KEY=re_...               # expéditeur
//   supabase secrets set MAIL_FROM="TontineManager <no-reply@votre-domaine.cm>"
//
// Planification (dashboard → Edge Functions → Schedules) :
//   every day at 08:00
//
// La clé Resend est lue d'abord dans les secrets de la fonction ; à défaut,
// dans le coffre Vault (installation antérieure). Rien n'est jamais exposé au
// navigateur : cette fonction s'exécute côté serveur avec la clé service_role.

Deno.serve(async () => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  }

  /** Valeur de démonstration ou vide → non configurée. */
  const real = (value?: string | null) =>
    Boolean(value) && !/a_remplacer|remplacer|change[-_]?me|votre|xxxx/i.test(String(value))

  /** Secret : variables de la fonction d'abord, puis coffre Vault. */
  async function secret(name: string, envName: string): Promise<string | null> {
    const fromEnv = Deno.env.get(envName)
    if (real(fromEnv)) return String(fromEnv).trim()

    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/get_app_secret`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ secret_name: name }),
    })
    if (!res.ok) return null
    const value = await res.json()
    return real(value) ? String(value) : null
  }

  const apiKey = await secret('resend_api_key', 'RESEND_API_KEY')
  const from = (await secret('reminder_from_email', 'MAIL_FROM')) ?? 'onboarding@resend.dev'

  if (!apiKey) {
    return new Response(
      JSON.stringify({
        ok: false,
        error:
          'RESEND_API_KEY absente. Ajoutez-la avec : supabase secrets set RESEND_API_KEY=re_...',
      }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    )
  }

  // Rappels arrivés à échéance et non encore traités.
  const dueRes = await fetch(
    `${supabaseUrl}/rest/v1/notifications?status=eq.scheduled&scheduled_at=lte.${new Date().toISOString()}&select=*`,
    { headers }
  )
  const due = (await dueRes.json()) as Array<{
    id: string
    member_id: string | null
    subject: string | null
    body: string | null
  }>

  if (!Array.isArray(due)) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Lecture des rappels impossible.', detail: due }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }

  let sent = 0
  const failures: string[] = []

  for (const notification of due) {
    if (!notification.member_id) continue

    const memberRes = await fetch(
      `${supabaseUrl}/rest/v1/members?id=eq.${notification.member_id}&select=email,full_name&limit=1`,
      { headers }
    )
    const members = (await memberRes.json()) as { email: string; full_name: string }[]
    const member = Array.isArray(members) ? members[0] : null
    if (!member?.email) continue

    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from,
        to: member.email,
        subject: notification.subject ?? 'Rappel de cotisation',
        html: `<p>${(notification.body ?? '').replace(/\n/g, '<br>')}</p>`,
      }),
    })

    const patch = emailRes.ok
      ? { status: 'sent', sent_at: new Date().toISOString() }
      : { status: 'failed', error_message: `HTTP ${emailRes.status}` }

    if (emailRes.ok) sent += 1
    else failures.push(`${member.email}: HTTP ${emailRes.status}`)

    await fetch(`${supabaseUrl}/rest/v1/notifications?id=eq.${notification.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(patch),
    })
  }

  return new Response(JSON.stringify({ ok: true, sent, failures }), {
    headers: { 'Content-Type': 'application/json' },
  })
})
