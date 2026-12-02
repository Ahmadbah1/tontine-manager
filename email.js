// Rappels de cotisation par email.
//
// Comme src/lib/mail.js, ce module privilégie les variables d'environnement :
// le projet doit fonctionner après un simple `git clone` + variables sur
// l'hébergeur, sans coffre externe. Un repli vers Supabase Vault reste possible
// pour les installations antérieures.

import { getSecret } from './vault'

const FROM_FALLBACK = 'onboarding@resend.dev'

/** Valeur de démonstration ou vide → non configurée. */
function real(value) {
  return Boolean(value) && !/a_remplacer|remplacer|change[-_]?me|votre|xxxx/i.test(String(value))
}

async function resendKey() {
  const fromEnv = process.env.RESEND_API_KEY
  if (real(fromEnv)) return String(fromEnv).trim()
  const fromVault = await getSecret('resend_api_key')
  return real(fromVault) ? String(fromVault) : null
}

async function senderAddress() {
  const fromEnv = process.env.MAIL_FROM
  if (real(fromEnv)) return String(fromEnv).trim()
  const fromVault = (await getSecret('reminder_from_email')) ?? (await getSecret('resend_from'))
  return real(fromVault) ? String(fromVault) : FROM_FALLBACK
}

async function sendReminderEmail(payload) {
  const from = payload.from ?? (await senderAddress())
  const apiKey = await resendKey()

  if (!apiKey) {
    return {
      ok: false,
      provider: 'resend',
      error:
        "Aucune clé d'envoi email. Renseignez RESEND_API_KEY et MAIL_FROM dans les variables d'environnement du projet.",
    }
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: payload.to,
        subject: payload.subject,
        html: renderEmailHtml(payload.subject, payload.body),
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      return {
        ok: false,
        provider: 'resend',
        error: json?.message ?? `HTTP ${res.status}`,
      }
    }
    return { ok: true, provider: 'resend', id: json?.id }
  } catch (error) {
    return { ok: false, provider: 'resend', error: error.message }
  }
}

function renderEmailHtml(subject, body) {
  const site = String(process.env.APP_URL ?? '').replace(/\/+$/, '')
  const banner = site
    ? `<img src="${site}/logo.png" alt="Tontine Manager" width="196" style="display:block;border:0;outline:none;text-decoration:none;height:auto;max-width:196px">`
    : '<span style="font-size:18px;font-weight:800;color:#034ea1">TontineManager CM</span>'

  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb">
        <tr><td style="background:#ffffff;padding:20px 24px;border-bottom:1px solid #e5e7eb">
          ${banner}
        </td></tr>
        <tr><td style="padding:24px">
          <h1 style="margin:0 0 12px;font-size:20px;color:#111827">${escapeHtml(subject)}</h1>
          <p style="margin:0;font-size:15px;line-height:1.6;color:#374151;white-space:pre-line">${escapeHtml(body)}</p>
        </td></tr>
        <tr><td style="padding:16px 24px;border-top:1px solid #e5e7eb;background:#fafafa">
          <p style="margin:0;font-size:12px;color:#6b7280">Rappel automatique — merci de ne pas répondre à ce message.</p>
        </td></tr>
      </table>
      <p style="max-width:560px;margin:16px auto 0;font-size:11px;color:#9ca3af;text-align:center">TontineManager CM · Yaoundé, Cameroun</p>
    </td></tr>
  </table>
</body></html>`
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Canaux disponibles : email, WhatsApp, Telegram. */
async function channelStatus() {
  const [resend, whatsappEnv, telegramEnv, whatsapp, telegram] = await Promise.all([
    resendKey(),
    Promise.resolve(process.env.WHATSAPP_TOKEN),
    Promise.resolve(process.env.TELEGRAM_BOT_TOKEN),
    getSecret('whatsapp_token'),
    getSecret('telegram_bot_token'),
  ])

  return {
    email: Boolean(resend),
    whatsapp: real(whatsappEnv) || real(whatsapp),
    telegram: real(telegramEnv) || real(telegram),
  }
}

export { channelStatus, renderEmailHtml, sendReminderEmail }
