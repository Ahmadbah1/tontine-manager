import { NextResponse } from 'next/server'
import { userClient, currentUser } from '@/lib/auth'
import { buildReceiptPdf } from '@/lib/pdf'
import { amountInWords } from '@/lib/money'
import { formatDateFR } from '@/lib/modeling'
import { originOf, urlFor } from '@/lib/origin'

export const dynamic = 'force-dynamic'

const METHODS = {
  mobile_money: 'Mobile Money',
  cash: 'Espèces',
  bank: 'Virement bancaire',
  other: 'Autre',
}

/** Téléchargement du reçu PDF d'un paiement. */
export async function GET(request, context) {
  const user = await currentUser()
  if (!user) return NextResponse.redirect(urlFor(request, '/login'), { status: 303 })

  const client = await userClient()
  if (!client) return NextResponse.json({ ok: false, error: 'Session expirée.' }, { status: 401 })

  const { id } = await context.params

  // RLS s'applique : un non-membre obtient simplement aucune ligne.
  const { data: payment, error } = await client
    .from('contributions')
    .select('*')
    .eq('id', id)
    .maybeSingle()

  if (error || !payment) {
    return NextResponse.json({ ok: false, error: 'Paiement introuvable.' }, { status: 404 })
  }

  if (!payment.receipt_number) {
    return NextResponse.json(
      { ok: false, error: "Ce paiement n'a pas de reçu." },
      { status: 409 }
    )
  }

  if (payment.status === 'cancelled') {
    return NextResponse.json(
      {
        ok: false,
        error: `Paiement ${payment.receipt_number} annulé le ${formatDateFR(payment.voided_at)} : aucun reçu ne peut être délivré.`,
      },
      { status: 409 }
    )
  }

  const [{ data: tontine }, { data: member }, { data: round }, { data: recorder }] =
    await Promise.all([
      client.from('tontines').select('name').eq('id', payment.tontine_id).maybeSingle(),
      client.from('members').select('full_name').eq('id', payment.member_id).maybeSingle(),
      payment.round_id
        ? client
            .from('tontine_rounds')
            .select('round_number')
            .eq('id', payment.round_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      payment.recorded_by
        ? client.from('members').select('full_name').eq('id', payment.recorded_by).maybeSingle()
        : Promise.resolve({ data: null }),
    ])

  const pdf = buildReceiptPdf({
    receiptNumber: payment.receipt_number,
    memberName: member?.full_name ?? 'Membre',
    tontineName: tontine?.name ?? 'Tontine',
    amount: Number(payment.amount),
    amountInWords: amountInWords(Number(payment.amount)),
    paymentDate: formatDateFR(payment.payment_date),
    method: METHODS[payment.payment_method] ?? payment.payment_method ?? '—',
    roundNumber: round?.round_number ?? null,
    reference: payment.reference ?? '',
    recordedBy: recorder?.full_name ?? '',
    cancelled: payment.status === 'cancelled',
    issuedAt: new Date().toLocaleString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
  })

  const body = new Uint8Array(pdf)
  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${payment.receipt_number}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
