import { NextResponse } from 'next/server'
import { persistSession, AuthError, verifyCode } from '@/lib/auth'
import { originOf, urlFor } from '@/lib/origin'

export const dynamic = 'force-dynamic'

function redirectTo(request, path) {
  return NextResponse.redirect(urlFor(request, path), { status: 303 })
}

/** Activation du compte : le code recu par email ouvre la session. */
export async function POST(request) {
  const form = await request.formData().catch(() => null)
  const email = String(form?.get('email') ?? '').trim().toLowerCase()
  const token = String(form?.get('code') ?? '').replace(/\s+/g, '')
  const back = (message) =>
    redirectTo(
      request,
      '/login?mode=verify&email=' +
        encodeURIComponent(email) +
        '&error=' +
        encodeURIComponent(message)
    )

  if (!email || !token) return back('Saisissez le code reçu par email.')

  for (const type of ['signup', 'magiclink']) {
    try {
      const session = await verifyCode({ email, token, type })
      if (session?.access_token) {
        await persistSession(session)
        return redirectTo(request, '/')
      }
    } catch (error) {
      const message = error instanceof AuthError ? error.message : String(error)
      if (/expired|invalid|not found/i.test(message)) continue
      return back(message)
    }
  }

  return back('Code invalide ou expiré. Demandez-en un nouveau.')
}
