import { NextResponse } from 'next/server'
import { currentUser } from '@/lib/auth'
import { mailChannelStatus, selfVerificationEnabled } from '@/lib/mail'
import { vaultAvailable } from '@/lib/vault'

export const dynamic = 'force-dynamic'

/**
 * Diagnostic de configuration. Réservé aux administrateurs de plateforme
 * (`PLATFORM_ADMIN_EMAILS`).
 *
 * Ne révèle jamais la valeur d'un secret : seulement sa présence. C'est la
 * première page à ouvrir quand « aucun email ne part ».
 */
export async function GET() {
  const user = await currentUser()
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Authentification requise.' }, { status: 401 })
  }

  const adminEmails = (process.env.PLATFORM_ADMIN_EMAILS ?? '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean)

  if (!adminEmails.includes((user.email ?? '').toLowerCase())) {
    return NextResponse.json({ ok: false, error: 'Accès réservé.' }, { status: 403 })
  }

  const mail = await mailChannelStatus()
  // Le mode par défaut active les comptes sans code quand aucun canal n'existe.
  const selfVerify = await selfVerificationEnabled({ hasChannel: mail.ok })

  return NextResponse.json({
    ok: true,
    mail: {
      channel: mail.canal,
      configured: mail.ok,
      detail: mail.detail,
    },
    signup: {
      // « code » = le compte attend un code ; « auto » = activation immédiate.
      activation: mail.ok ? 'code' : selfVerify ? 'auto' : 'bloquee',
      self_verification: selfVerify,
    },
    vault: { available: vaultAvailable() },
    app_url: process.env.APP_URL ?? null,
  })
}
