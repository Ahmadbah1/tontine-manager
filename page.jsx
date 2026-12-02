import Link from 'next/link'
import Logo from '@/components/Logo'
import PrefsBar from '@/components/PrefsBar'
import { redirect } from 'next/navigation'
import { currentUser, userClient } from '@/lib/auth'
import { loadDashboard } from '@/lib/supabase'
import { formatDateFor, formatFCFA } from '@/lib/modeling'
import { getT, getTheme } from '@/lib/prefs'

export const dynamic = 'force-dynamic'

const INPUT =
  'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm dark:border-[#2a4d7d]'
const LABEL = 'block text-sm font-medium text-gray-700 dark:text-slate-200'
const TH =
  'px-6 py-3 font-medium bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500 dark:bg-[#14355e] dark:text-slate-400'
const TD = 'px-6 py-3'

export default async function CaissePage({ searchParams }) {
  const user = await currentUser()
  if (!user) redirect('/login')

  const params = await searchParams
  const flash = typeof params?.msg === 'string' ? params.msg : null
  const flashError = params?.level === 'error'
  const inviteLink = typeof params?.invite === 'string' ? params.invite : null
  const inviteWho = typeof params?.who === 'string' ? params.who : null
  const invitePhone = typeof params?.phone === 'string' ? params.phone : null

  const data = await loadDashboard()
  const client = await userClient()
  const { locale, t } = await getT()
  const theme = await getTheme()

  const [balances, standings] = await Promise.all([
    client ? client.from('tontine_balances').select('*') : Promise.resolve({ data: [] }),
    client ? client.from('member_standings').select('*') : Promise.resolve({ data: [] }),
  ])

  // Paiements visibles (RLS), les plus récents d'abord.
  const payments = [...data.contributions]
    .filter((c) => c.status === 'paid' || c.status === 'cancelled')
    .sort((a, b) => String(b.payment_date).localeCompare(String(a.payment_date)))

  const nameOf = (memberId) => data.members.find((m) => m.id === memberId)?.full_name ?? t('common.none')
  const tontineOf = (tontineId) => data.tontines.find((x) => x.id === tontineId)?.name ?? t('common.none')
  const roundOf = (roundId) => data.rounds.find((r) => r.id === roundId)?.round_number ?? null

  const totalCollected = payments
    .filter((c) => c.status === 'paid')
    .reduce((sum, c) => sum + Number(c.amount), 0)

  const METHODS = [
    { value: 'mobile_money', label: t('caisse.methodMobile') },
    { value: 'cash', label: t('caisse.methodCash') },
    { value: 'bank', label: t('caisse.methodBank') },
    { value: 'other', label: t('caisse.methodOther') },
  ]

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Logo size={38} />
            <Link
              href="/"
              className="mt-3 block text-sm text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {t('nav.backToDashboard')}
            </Link>
            <h1 className="mt-2 text-2xl font-bold text-gray-900 dark:text-slate-50">
              {t('caisse.title')}
            </h1>
            <p className="text-sm text-gray-500 dark:text-slate-400">{t('caisse.subtitle')}</p>
          </div>
          <div className="flex flex-col items-end gap-3">
            <PrefsBar
              locale={locale}
              theme={theme}
              labels={{
                language: t('common.language'),
                themeLight: t('common.themeLight'),
                themeDark: t('common.themeDark'),
                themeSystem: t('common.themeSystem'),
              }}
            />
            <div className="rounded-xl border border-gray-200 bg-white px-4 py-3 text-right dark:border-[#1e3d66] dark:bg-[#0f2a4d]">
              <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-slate-400">
                {t('caisse.totalCollected')}
              </p>
              <p className="text-lg font-bold text-gray-900 dark:text-slate-50">
                {formatFCFA(totalCollected)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {flash && (
        <div
          className={`mt-5 rounded-xl border px-4 py-3 text-sm ${
            flashError
              ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
          }`}
        >
          {flash}
        </div>
      )}

      {inviteLink && (
        <section className="card mt-5 border-emerald-200 p-5 dark:border-emerald-800">
          <h2 className="font-semibold text-gray-900 dark:text-slate-50">
            {inviteWho
              ? t('caisse.inviteLinkFor', { name: inviteWho })
              : t('caisse.inviteLinkTitle')}
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">{t('caisse.inviteHelp')}</p>
          <div className="mt-3 flex flex-col gap-2">
            <input
              readOnly
              value={inviteLink}
              className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 font-mono text-xs text-gray-700 dark:border-[#2a4d7d] dark:bg-[#153a66] dark:text-slate-200"
            />
            <a
              href={`https://wa.me/${(invitePhone || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                t('caisse.whatsappMessage', { link: inviteLink })
              )}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
            >
              {t('caisse.sendWhatsApp')}
            </a>
          </div>
        </section>
      )}

      {/* --- Encaisser --- */}
      <section className="card mt-6 p-6">
        <h2 className="font-semibold text-gray-900 dark:text-slate-50">{t('caisse.recordTitle')}</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">{t('caisse.recordHelp')}</p>

        {data.tontines.length === 0 ? (
          <p className="mt-4 text-sm text-gray-500 dark:text-slate-400">
            {t('caisse.noTontineCreate')}
          </p>
        ) : (
          <form action="/api/payments" method="post" className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL}>{t('common.tontine')}</label>
              <select name="tontineId" required className={INPUT}>
                {data.tontines.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={LABEL}>{t('caisse.roundOptional')}</label>
              <select name="roundId" className={INPUT}>
                <option value="">{t('caisse.noRound')}</option>
                {data.rounds.map((r) => (
                  <option key={r.id} value={r.id}>
                    {t('common.tour', { n: r.round_number })} · {tontineOf(r.tontine_id)} ·{' '}
                    {formatDateFor(r.due_date, locale)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={LABEL}>{t('common.member')}</label>
              <select name="memberId" required className={INPUT}>
                <option value="">{t('caisse.choose')}</option>
                {data.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={LABEL}>{t('caisse.amountFCFA')}</label>
              <input
                name="amount"
                type="number"
                min="100"
                step="100"
                required
                placeholder="50000"
                className={INPUT}
              />
            </div>

            <div>
              <label className={LABEL}>{t('caisse.method')}</label>
              <select name="method" className={INPUT} defaultValue="mobile_money">
                {METHODS.map((method) => (
                  <option key={method.value} value={method.value}>
                    {method.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={LABEL}>{t('caisse.paymentDate')}</label>
              <input name="paymentDate" type="date" className={INPUT} />
            </div>

            <div className="sm:col-span-2">
              <label className={LABEL}>{t('caisse.referenceLabel')}</label>
              <input name="reference" placeholder="MOMO-88213" className={INPUT} />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full rounded-xl bg-cameroon-blue px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
              >
                {t('caisse.submitPayment')}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* --- Inviter un membre --- */}
      <section className="card mt-6 p-6">
        <h2 className="font-semibold text-gray-900 dark:text-slate-50">{t('caisse.inviteTitle')}</h2>
        <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">{t('caisse.inviteIntro')}</p>

        {data.tontines.length === 0 ? (
          <p className="mt-4 text-sm text-gray-500 dark:text-slate-400">{t('common.noTontine')}</p>
        ) : (
          <form action="/api/invitations" method="post" className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className={LABEL}>{t('common.tontine')}</label>
              <select name="tontineId" required className={INPUT}>
                {data.tontines.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={LABEL}>{t('caisse.fullName')}</label>
              <input name="fullName" required placeholder="Aïssatou Bello" className={INPUT} />
            </div>

            <div>
              <label className={LABEL}>{t('caisse.phoneRecommended')}</label>
              <input
                name="phone"
                inputMode="tel"
                placeholder="+237 6 99 11 22 33"
                className={INPUT}
              />
              <p className="mt-1 text-xs text-gray-400 dark:text-slate-500">
                {t('caisse.phoneHelp')}
              </p>
            </div>

            <div>
              <label className={LABEL}>{t('caisse.emailOptional')}</label>
              <input
                name="email"
                type="email"
                placeholder={t('common.optional')}
                className={INPUT}
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                className="w-full rounded-xl border border-brand-700 dark:border-brand-400 px-4 py-2.5 text-sm font-semibold text-brand-700 dark:text-brand-400 transition hover:bg-brand-50 dark:hover:bg-brand-950/40"
              >
                {t('caisse.submitInvite')}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* --- Situation par tontine --- */}
      {(balances.data ?? []).length > 0 && (
        <section className="card mt-6 overflow-hidden">
          <h2 className="border-b border-gray-100 px-6 py-4 font-semibold text-gray-900 dark:border-[#1e3d66] dark:text-slate-50">
            {t('caisse.balancesTitle')}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className={TH}>{t('common.tontine')}</th>
                  <th className={TH}>{t('common.members')}</th>
                  <th className={TH}>{t('common.collected')}</th>
                  <th className={TH}>{t('caisse.outstanding')}</th>
                  <th className={TH}>{t('caisse.payments')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#1e3d66]">
                {(balances.data ?? []).map((row) => (
                  <tr key={row.tontine_id}>
                    <td className={`${TD} font-medium text-gray-900 dark:text-slate-50`}>{row.name}</td>
                    <td className={`${TD} text-gray-700 dark:text-slate-200`}>{row.members_count}</td>
                    <td className={`${TD} font-medium text-emerald-700 dark:text-brand-400`}>
                      {formatFCFA(Number(row.collected))}
                    </td>
                    <td className={`${TD} text-amber-700 dark:text-amber-400`}>
                      {formatFCFA(Number(row.outstanding))}
                    </td>
                    <td className={`${TD} text-gray-700 dark:text-slate-200`}>{row.payments_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* --- Impayés --- */}
      {(standings.data ?? []).some((s) => Number(s.balance_due) > 0) && (
        <section className="card mt-6 overflow-hidden">
          <h2 className="border-b border-gray-100 px-6 py-4 font-semibold text-gray-900 dark:border-[#1e3d66] dark:text-slate-50">
            {t('caisse.lateTitle')}
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className={TH}>{t('common.member')}</th>
                  <th className={TH}>{t('common.tontine')}</th>
                  <th className={TH}>{t('caisse.roundsDue')}</th>
                  <th className={TH}>{t('caisse.due')}</th>
                  <th className={TH}>{t('caisse.paid')}</th>
                  <th className={TH}>{t('caisse.remaining')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#1e3d66]">
                {(standings.data ?? [])
                  .filter((s) => Number(s.balance_due) > 0)
                  .map((s) => (
                    <tr key={`${s.tontine_id}-${s.member_id}`}>
                      <td className={`${TD} font-medium text-gray-900 dark:text-slate-50`}>
                        {s.full_name}
                      </td>
                      <td className={`${TD} text-gray-600 dark:text-slate-300`}>
                        {tontineOf(s.tontine_id)}
                      </td>
                      <td className={`${TD} text-gray-700 dark:text-slate-200`}>{s.rounds_due}</td>
                      <td className={`${TD} text-gray-700 dark:text-slate-200`}>
                        {formatFCFA(Number(s.expected))}
                      </td>
                      <td className={`${TD} text-emerald-700 dark:text-brand-400`}>
                        {formatFCFA(Number(s.paid))}
                      </td>
                      <td className={`${TD} font-semibold text-red-700 dark:text-red-400`}>
                        {formatFCFA(Number(s.balance_due))}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* --- Journal de caisse --- */}
      <section className="card mt-6 overflow-hidden">
        <h2 className="border-b border-gray-100 px-6 py-4 font-semibold text-gray-900 dark:border-[#1e3d66] dark:text-slate-50">
          {t('caisse.journalTitle')}
        </h2>

        {payments.length === 0 ? (
          <p className="px-6 py-6 text-sm text-gray-500 dark:text-slate-400">
            {t('caisse.noPayments')}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className={TH}>{t('caisse.receipt')}</th>
                  <th className={TH}>{t('common.date')}</th>
                  <th className={TH}>{t('common.member')}</th>
                  <th className={TH}>{t('common.tontine')}</th>
                  <th className={TH}>{t('common.amount')}</th>
                  <th className={TH}>{t('caisse.receiptPdf')}</th>
                  <th className={TH}>{t('common.action')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#1e3d66]">
                {payments.map((payment) => {
                  const cancelled = payment.status === 'cancelled'
                  return (
                    <tr
                      key={payment.id}
                      className={cancelled ? 'bg-red-50/40 dark:bg-red-950/20' : ''}
                    >
                      <td className={`${TD} font-mono text-xs text-gray-700 dark:text-slate-200`}>
                        {payment.receipt_number ?? t('common.none')}
                      </td>
                      <td className={`${TD} text-gray-600 dark:text-slate-300`}>
                        {formatDateFor(payment.payment_date, locale)}
                      </td>
                      <td className={`${TD} font-medium text-gray-900 dark:text-slate-50`}>
                        {nameOf(payment.member_id)}
                        {roundOf(payment.round_id) && (
                          <span className="ml-1 text-xs text-gray-400 dark:text-slate-500">
                            {t('caisse.roundShort', { n: roundOf(payment.round_id) })}
                          </span>
                        )}
                      </td>
                      <td className={`${TD} text-gray-600 dark:text-slate-300`}>
                        {tontineOf(payment.tontine_id)}
                      </td>
                      <td
                        className={`${TD} font-medium ${
                          cancelled
                            ? 'text-gray-400 line-through dark:text-slate-500'
                            : 'text-gray-900 dark:text-slate-50'
                        }`}
                      >
                        {formatFCFA(Number(payment.amount))}
                      </td>
                      <td className={TD}>
                        {payment.receipt_number && !cancelled ? (
                          <a
                            href={`/recus/${payment.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-medium text-brand-700 dark:text-brand-400 hover:underline dark:text-brand-400"
                          >
                            {t('caisse.download')}
                          </a>
                        ) : (
                          <span className="text-xs text-gray-400 dark:text-slate-500">
                            {t('common.none')}
                          </span>
                        )}
                      </td>
                      <td className={TD}>
                        {cancelled ? (
                          <span className="badge bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300">
                            {t('status.void')}
                          </span>
                        ) : (
                          <details className="group">
                            <summary className="cursor-pointer list-none text-xs text-gray-500 hover:text-red-700 dark:text-slate-400 dark:hover:text-red-400">
                              {t('caisse.cancel')}
                            </summary>
                            <form
                              action="/api/payments/void"
                              method="post"
                              className="mt-2 space-y-2"
                            >
                              <input type="hidden" name="contributionId" value={payment.id} />
                              <input
                                name="reason"
                                required
                                minLength={5}
                                placeholder={t('caisse.cancelReason')}
                                className="w-full rounded border border-gray-300 px-2 py-1 text-xs dark:border-[#2a4d7d]"
                              />
                              <button
                                type="submit"
                                className="rounded bg-red-600 px-2 py-1 text-xs font-medium text-white"
                              >
                                {t('caisse.confirmCancel')}
                              </button>
                            </form>
                          </details>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="mt-6 text-center text-xs text-gray-400 dark:text-slate-500">
        {t('caisse.footer')}
      </p>
    </main>
  )
}
