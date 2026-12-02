// Envoi d'emails transactionnels (confirmation de compte, réinitialisation).
//
// CE MODULE LIT D'ABORD LES VARIABLES D'ENVIRONNEMENT, puis, en dernier
// recours, un éventuel coffre Supabase Vault.
//
// Pourquoi : un dépôt GitHub doit tourner seul. Exiger un coffre externe pour
// envoyer un simple code de confirmation rendait l'installation fragile — un
// déploiement neuf ne pouvait activer aucun compte. Désormais, deux variables
// suffisent (RESEND_API_KEY + MAIL_FROM, ou GMAIL_USER + GMAIL_APP_PASSWORD).
//
// Canaux, dans cet ordre :
//   1. Resend        — RESEND_API_KEY, expéditeur MAIL_FROM
//   2. Gmail SMTP    — GMAIL_USER + GMAIL_APP_PASSWORD (mot de passe d'application)
//
// Si aucun canal n'est configuré, l'inscription reste possible : le compte est
// créé et la route d'inscription explique quoi faire (voir signup/route.js).

const SUPABASE_URL = process.env.SUPABASE_URL ?? ''
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''

const cache = (globalThis.__mailVaultCache ??= {})

/** Une valeur de démonstration ne compte jamais comme une configuration. */
function real(value) {
  return Boolean(value) && !/a_remplacer|remplacer|change[-_]?me|votre|xxxx/i.test(String(value))
}

/**
 * Secret : variable d'environnement d'abord (nom en majuscules), puis Vault.
 * Le repli Vault permet à une installation existante de continuer à marcher.
 */
async function secret(name, envName) {
  const fromEnv = process.env[envName ?? name.toUpperCase()]
  if (real(fromEnv)) return String(fromEnv).trim()

  if (name in cache) return cache[name]
  if (!SUPABASE_URL || !SERVICE_KEY) return null

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_app_secret`, {
      method: 'POST',
      headers: {
        apikey: SERVICE_KEY,
        Authorization: `Bearer ${SERVICE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ secret_name: name }),
      cache: 'no-store',
    })
    const value = res.ok ? await res.json() : null
    cache[name] = real(value) ? String(value) : null
    return cache[name]
  } catch {
    return null
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/**
 * Adresse publique du site, pour les images des emails.
 * Si APP_URL n'est pas définie, on renvoie une chaîne vide : le bandeau du logo
 * est alors omis plutôt que de pointer vers un domaine qui n'est pas le vôtre.
 */
function siteUrl() {
  return String(process.env.APP_URL ?? '').replace(/\/+$/, '')
}

/** Gabarit commun, sobre, lisible sur mobile. */
function layout({ title, intro, code, after, footer }) {
  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb">
        <tr><td style="background:#ffffff;padding:20px 24px;border-bottom:1px solid #e5e7eb">
          ${
            siteUrl()
              ? `<img src="${siteUrl()}/logo.png" alt="Tontine Manager" width="196" style="display:block;border:0;outline:none;text-decoration:none;height:auto;max-width:196px">`
              : '<span style="font-size:18px;font-weight:800;color:#034ea1">TontineManager CM</span>'
          }
        </td></tr>
        <tr><td style="padding:24px 24px 8px">
          <h1 style="margin:0 0 10px;font-size:20px;color:#111827">${escapeHtml(title)}</h1>
          <p style="margin:0;font-size:15px;line-height:1.6;color:#374151">${escapeHtml(intro)}</p>
        </td></tr>
        ${
          code
            ? `<tr><td style="padding:8px 24px 0">
          <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:18px;text-align:center">
            <p style="margin:0 0 6px;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#034ea1">Votre code</p>
            <p style="margin:0;font-size:32px;font-weight:800;letter-spacing:0.22em;color:#0b3f86">${escapeHtml(code)}</p>
          </div>
          <p style="margin:10px 0 0;font-size:12px;color:#6b7280">Ce code est valable une heure et ne peut servir qu'une fois.</p>
        </td></tr>`
            : ''
        }
        <tr><td style="padding:16px 24px 24px">
          <p style="margin:0;font-size:14px;line-height:1.6;color:#374151">${escapeHtml(after)}</p>
        </td></tr>
        <tr><td style="padding:16px 24px;border-top:1px solid #e5e7eb;background:#fafafa">
          <p style="margin:0;font-size:12px;color:#6b7280">${escapeHtml(footer)}</p>
        </td></tr>
      </table>
      <p style="max-width:560px;margin:16px auto 0;font-size:11px;color:#9ca3af;text-align:center">TontineManager CM · Yaoundé, Cameroun</p>
    </td></tr>
  </table>
</body></html>`
}

async function sendViaResend({ to, subject, html }) {
  const apiKey = await secret('resend_api_key', 'RESEND_API_KEY')
  if (!apiKey || apiKey.length < 12) {
    return { ok: false, canal: 'resend', error: 'RESEND_API_KEY absente' }
  }

  const from =
    (await secret('reminder_from_email', 'MAIL_FROM')) ??
    (await secret('resend_from', 'MAIL_FROM')) ??
    'onboarding@resend.dev'

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, subject, html }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) return { ok: false, canal: 'resend', error: json?.message ?? `HTTP ${res.status}` }
    return { ok: true, canal: 'resend', id: json?.id }
  } catch (error) {
    return { ok: false, canal: 'resend', error: error.message }
  }
}

/**
 * Gmail SMTP sans dépendance : poignée de main brute sur le port 465 (TLS).
 * Nécessite un mot de passe d'application Google (16 caractères), pas le mot
 * de passe du compte — Google refuse l'authentification basique sinon.
 */
async function sendViaGmail({ to, subject, html }) {
  const user = await secret('gmail_user', 'GMAIL_USER')
  const pass = await secret('gmail_app_password', 'GMAIL_APP_PASSWORD')
  if (!user || !pass) {
    return { ok: false, canal: 'gmail', error: 'GMAIL_USER / GMAIL_APP_PASSWORD absents' }
  }

  const tls = await import('node:tls')

  const b64 = (v) => Buffer.from(v).toString('base64')
  const message = [
    `From: TontineManager CM <${user}>`,
    `To: ${to}`,
    `Subject: =?UTF-8?B?${b64(subject)}?=`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(html).replace(/(.{76})/g, '$1\r\n'),
  ].join('\r\n')

  return await new Promise((resolve) => {
    let step = 0
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      try {
        socket.end()
      } catch {}
      resolve(result)
    }

    const socket = tls.connect(465, 'smtp.gmail.com', { servername: 'smtp.gmail.com' }, () => {})
    socket.setTimeout(20000)
    socket.on('timeout', () => finish({ ok: false, canal: 'gmail', error: 'délai SMTP dépassé' }))
    socket.on('error', (error) => finish({ ok: false, canal: 'gmail', error: error.message }))

    let buffer = ''
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8')
      let index
      while ((index = buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0, index)
        buffer = buffer.slice(index + 2)
        const reply = line.slice(0, 3)
        // Le serveur peut répondre sur plusieurs lignes : on attend la dernière.
        if (line[3] === '-') continue
        if (/^[45]/.test(reply) && step > 0) {
          return finish({ ok: false, canal: 'gmail', error: `${reply} ${line.slice(4)}` })
        }
        step += 1
        if (step === 1) socket.write('EHLO tontine-manager-cm\r\n')
        else if (step === 2) socket.write('AUTH LOGIN\r\n')
        else if (step === 3) socket.write(`${b64(user)}\r\n`)
        else if (step === 4) socket.write(`${b64(pass)}\r\n`)
        else if (step === 5) socket.write(`MAIL FROM:<${user}>\r\n`)
        else if (step === 6) socket.write(`RCPT TO:<${to}>\r\n`)
        else if (step === 7) socket.write('DATA\r\n')
        else if (step === 8) {
          socket.write(message + '\r\n.\r\n')
        } else if (step === 9) {
          socket.write('QUIT\r\n')
          return finish({ ok: true, canal: 'gmail' })
        }
      }
    })
  })
}

/**
 * Y a-t-il un canal d'envoi configuré ?
 *
 * Sans cette information, l'inscription ne pouvait pas savoir si le code de
 * vérification allait pouvoir partir, et présentait un échec d'envoi comme un
 * échec de création de compte.
 */
export async function mailChannelStatus() {
  const resendKey = await secret('resend_api_key', 'RESEND_API_KEY')
  if (real(resendKey) && resendKey.length >= 12) {
    return { ok: true, canal: 'resend', detail: 'Resend configuré.' }
  }

  const gmailUser = await secret('gmail_user', 'GMAIL_USER')
  const gmailPass = await secret('gmail_app_password', 'GMAIL_APP_PASSWORD')
  if (real(gmailUser) && real(gmailPass)) {
    return { ok: true, canal: 'gmail', detail: 'Gmail SMTP configuré.' }
  }

  return {
    ok: false,
    canal: null,
    detail: 'Aucun canal email. Renseignez RESEND_API_KEY + MAIL_FROM, ou GMAIL_USER + GMAIL_APP_PASSWORD.',
  }
}

/**
 * Faut-il activer les comptes sans code ?
 *
 * Trois modes, par ordre de priorité :
 *   · SELF_VERIFICATION=on    → toujours (déconseillé si un canal email existe)
 *   · SELF_VERIFICATION=off   → jamais : un compte sans code reste en attente
 *   · défaut (« auto »)       → on n'active sans code QUE s'il n'existe aucun
 *                               canal email ; sinon le code est exigé.
 *
 * Ce défaut « auto » est ce qui rend l'inscription fonctionnelle dès la
 * première installation : avec seulement SUPABASE_URL et les clés, on peut
 * créer un compte et travailler. Dès qu'un canal email est renseigné, la
 * vérification par code reprend automatiquement.
 *
 * Un réglage en base (`app_settings.self_verification`) reste lu en priorité
 * s'il existe : 'on' ou 'off'.
 */
export async function selfVerificationEnabled({ hasChannel = false } = {}) {
  const fromEnv = String(process.env.SELF_VERIFICATION ?? '').toLowerCase().trim()

  if (fromEnv === 'on' || fromEnv === 'true' || fromEnv === '1') return true
  if (fromEnv === 'off' || fromEnv === 'false' || fromEnv === '0') return false

  const fromDb = await settingValue('self_verification')
  if (fromDb === 'on') return true
  if (fromDb === 'off') return false

  // Mode « auto » : l'activation directe comble l'absence de canal email.
  return !hasChannel
}

/** Lit une valeur de `app_settings`, ou null. */
async function settingValue(key) {
  if (!SUPABASE_URL || !SERVICE_KEY) return null
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/app_settings?select=value&key=eq.${encodeURIComponent(key)}`,
      {
        headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
        cache: 'no-store',
      }
    )
    if (!res.ok) return null
    const rows = await res.json()
    const value = String(rows?.[0]?.value ?? '').toLowerCase().trim()
    return value || null
  } catch {
    return null
  }
}

/**
 * Envoie un message par le premier canal disponible.
 * @returns {Promise<{ok:boolean, canal?:string, error?:string, tentatives?:object[]}>}
 */
export async function sendMail({ to, subject, html }) {
  const tentatives = []
  for (const canal of [sendViaResend, sendViaGmail]) {
    const result = await canal({ to, subject, html })
    tentatives.push({ canal: result.canal, ok: result.ok, error: result.error })
    if (result.ok) return { ...result, tentatives }
  }
  return {
    ok: false,
    error: 'Aucun canal email disponible.',
    tentatives,
  }
}

/** Message de confirmation de compte. */
export function verificationEmail({ fullName, code }) {
  return {
    subject: `${code} — confirmez votre compte TontineManager CM`,
    html: layout({
      title: 'Confirmez votre adresse',
      intro: `Bonjour ${fullName}, votre compte est créé. Saisissez le code ci-dessous pour l'activer.`,
      code,
      after:
        "Si vous n'êtes pas à l'origine de cette inscription, ignorez simplement ce message : le compte restera inactif.",
      footer: 'Confirmation de compte · ne répondez pas à ce message.',
    }),
  }
}

/** Message de réinitialisation de mot de passe. */
export function recoveryEmail({ fullName, code }) {
  return {
    subject: `${code} — réinitialisation de votre mot de passe`,
    html: layout({
      title: 'Nouveau mot de passe',
      intro: `Bonjour ${fullName}, vous avez demandé à réinitialiser votre mot de passe. Saisissez ce code pour choisir le nouveau.`,
      code,
      after:
        "Si vous n'avez rien demandé, ignorez ce message : votre mot de passe actuel reste valable.",
      footer: 'Réinitialisation de mot de passe · ne répondez pas à ce message.',
    }),
  }
}

export function isMailConfigured() {
  return Boolean(process.env.RESEND_API_KEY || process.env.GMAIL_USER)
}
