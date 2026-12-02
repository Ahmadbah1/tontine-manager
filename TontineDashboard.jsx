import Link from 'next/link'
import Logo from '@/components/Logo'
import PrefsBar from '@/components/PrefsBar'
import { Calendar, Coins, Mail, Plus, Users, Wallet } from 'lucide-react'
import { formatDateFor, formatFCFA } from '@/lib/modeling'

const TABS = [
  { id: 'overview', key: 'dash.tab.overview' },
  { id: 'tontines', key: 'dash.tab.tontines' },
  { id: 'members', key: 'dash.tab.members' },
  { id: 'rounds', key: 'dash.tab.rounds' },
  { id: 'reminders', key: 'dash.tab.reminders' },
]

export default function TontineDashboard({
  tontines,
  members,
  rounds,
  contributions,
  profile,
  userEmail,
  tab = 'overview',
  flash = null,
  flashError = false,
  locale = 'fr',
  theme = 'system',
  t,
}) {
  const totalCollected = contributions
    .filter((c) => c.status === 'paid')
    .reduce((sum, c) => sum + Number(c.amount), 0)

  const totalExpected = tontines.reduce((sum, x) => sum + Number(x.amount_per_contribution), 0)
  const paidCount = contributions.filter((c) => c.status === 'paid').length

  const roleLabel =
    profile?.role === 'treasurer'
      ? t('role.treasurer')
      : profile?.role === 'admin'
        ? t('role.admin')
        : t('role.member')

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <header className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-2">
          <Logo size={46} />
          <p className="text-sm text-gray-500 dark:text-slate-400">{t('app.pitch')}</p>
        </div>

        <div className="flex flex-col gap-3">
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
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/tontines/new"
              className="inline-flex items-center gap-2 rounded-xl bg-cameroon-blue px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:brightness-110"
            >
              <Plus size={16} /> {t('nav.newTontine')}
            </Link>
            <Link
              href="/caisse"
              className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#2a4d7d] dark:bg-[#0f2a4d] dark:text-slate-200 dark:hover:bg-[#1a4270]"
            >
              <Wallet size={16} /> {t('nav.caisse')}
            </Link>
            <Link
              href="/distributions"
              className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-gray-800 dark:bg-[#e8eef8] dark:text-[#081634] dark:hover:bg-white"
            >
              <Coins size={16} /> {t('nav.distributions')}
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#2a4d7d] dark:bg-[#0f2a4d] dark:text-slate-200 dark:hover:bg-[#1a4270]"
            >
              {t('nav.refresh')}
            </Link>
          </div>
        </div>
      </header>

      <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm dark:border-[#1e3d66] dark:bg-[#0f2a4d]">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700 dark:bg-brand-900 dark:text-brand-200">
          {initials(profile?.full_name ?? userEmail)}
        </span>
        <div className="leading-tight">
          <p className="font-semibold text-gray-900 dark:text-slate-50">
            {profile?.full_name ?? userEmail}
          </p>
          <p className="text-xs text-gray-500 dark:text-slate-400">
            {roleLabel} · {t('dash.youSeeOnlyYours')}
          </p>
        </div>
        <form action="/api/auth/login" method="post" className="ml-auto">
          <input type="hidden" name="mode" value="logout" />
          <button
            type="submit"
            className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-600 transition hover:bg-gray-50 dark:border-[#2a4d7d] dark:text-slate-300 dark:hover:bg-[#1a4270]"
          >
            {t('nav.logout')}
          </button>
        </form>
      </div>

      {flash && (
        <div
          className={`mt-4 rounded-xl border px-4 py-3 text-sm ${
            flashError
              ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200'
              : 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200'
          }`}
        >
          {flash}
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={<Wallet size={18} />}
          label={t('dash.stat.collected')}
          value={formatFCFA(totalCollected)}
          accent="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
        />
        <StatCard
          icon={<Calendar size={18} />}
          label={t('dash.stat.perRound')}
          value={formatFCFA(totalExpected)}
          accent="bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"
        />
        <StatCard
          icon={<Users size={18} />}
          label={t('dash.stat.members')}
          value={String(members.length)}
          accent="bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300"
        />
        <StatCard
          icon={<Mail size={18} />}
          label={t('dash.stat.paidContribs')}
          value={String(paidCount)}
          accent="bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
        />
      </div>

      <nav className="mt-8 flex gap-1 overflow-x-auto border-b border-gray-200 dark:border-[#1e3d66]">
        {TABS.map((item) => (
          <Link
            key={item.id}
            href={`/?tab=${item.id}`}
            className={`whitespace-nowrap px-4 py-2.5 text-sm font-medium transition ${
              tab === item.id
                ? 'border-b-2 border-brand-700 dark:border-brand-400 text-brand-700 dark:text-brand-400 dark:border-brand-400 dark:text-brand-400'
                : 'text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {t(item.key)}
          </Link>
        ))}
      </nav>

      <div className="mt-6">
        {tab === 'overview' && (
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {tontines.map((tontine) => {
              const tontineRounds = rounds.filter((r) => r.tontine_id === tontine.id)
              const next = [...tontineRounds].sort((a, b) => a.due_date.localeCompare(b.due_date))[0]
              const collected = contributions
                .filter((c) => c.tontine_id === tontine.id && c.status === 'paid')
                .reduce((s, c) => s + Number(c.amount), 0)

              return (
                <article key={tontine.id} className="card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-gray-900 dark:text-slate-50">
                        {tontine.name}
                      </h3>
                      <p className="mt-0.5 text-xs uppercase tracking-wide text-gray-400 dark:text-slate-500">
                        {t(`type.${tontine.type}`)} · {t('dash.everyDays', { n: tontine.frequency_days })}
                      </p>
                    </div>
                    <StatusBadge status={tontine.status} t={t} />
                  </div>

                  <dl className="mt-4 space-y-2 text-sm">
                    <Row
                      label={t('dash.contribution')}
                      value={formatFCFA(Number(tontine.amount_per_contribution))}
                    />
                    <Row label={t('dash.stat.collected')} value={formatFCFA(collected)} />
                    <Row
                      label={t('dash.nextDue')}
                      value={next ? formatDateFor(next.due_date, locale) : t('common.none')}
                    />
                  </dl>

                  <form action="/api/reminders/send" method="post" className="mt-4">
                    <input type="hidden" name="tontineId" value={tontine.id} />
                    <button
                      type="submit"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#2a4d7d] dark:text-slate-200 dark:hover:bg-[#1a4270]"
                    >
                      <Mail size={15} /> {t('dash.sendReminders')}
                    </button>
                  </form>
                </article>
              )
            })}
          </section>
        )}

        {tab === 'tontines' && (
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500 dark:bg-[#14355e] dark:text-slate-400">
                <tr>
                  <Th>{t('common.name')}</Th>
                  <Th>{t('common.type')}</Th>
                  <Th>{t('dash.contribution')}</Th>
                  <Th>{t('dash.frequency')}</Th>
                  <Th>{t('dash.start')}</Th>
                  <Th>{t('common.status')}</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#1e3d66]">
                {tontines.map((tontine) => (
                  <tr key={tontine.id} className="hover:bg-gray-50 dark:hover:bg-[#14355e]">
                    <Td className="font-medium text-gray-900 dark:text-slate-50">{tontine.name}</Td>
                    <Td>{t(`type.${tontine.type}`)}</Td>
                    <Td>{formatFCFA(Number(tontine.amount_per_contribution))}</Td>
                    <Td>{t('common.days', { n: tontine.frequency_days })}</Td>
                    <Td>{formatDateFor(tontine.start_date, locale)}</Td>
                    <Td>
                      <StatusBadge status={tontine.status} t={t} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'members' && (
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500 dark:bg-[#14355e] dark:text-slate-400">
                <tr>
                  <Th>{t('common.member')}</Th>
                  <Th>{t('common.email')}</Th>
                  <Th>{t('common.phone')}</Th>
                  <Th>{t('common.role')}</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#1e3d66]">
                {members.map((member) => (
                  <tr key={member.id} className="hover:bg-gray-50 dark:hover:bg-[#14355e]">
                    <Td className="font-medium text-gray-900 dark:text-slate-50">{member.full_name}</Td>
                    <Td>{member.email}</Td>
                    <Td>{member.phone ?? t('common.none')}</Td>
                    <Td>
                      <span className="badge bg-gray-100 text-gray-700 dark:bg-[#153a66] dark:text-slate-200">
                        {t(`role.${member.role}`)}
                      </span>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'rounds' && (
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500 dark:bg-[#14355e] dark:text-slate-400">
                <tr>
                  <Th>{t('common.tontine')}</Th>
                  <Th>{t('common.round')}</Th>
                  <Th>{t('common.beneficiary')}</Th>
                  <Th>{t('common.dueDate')}</Th>
                  <Th>{t('dash.potAmount')}</Th>
                  <Th>{t('common.status')}</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-[#1e3d66]">
                {rounds.map((round) => (
                  <tr key={round.id} className="hover:bg-gray-50 dark:hover:bg-[#14355e]">
                    <Td>{tontines.find((x) => x.id === round.tontine_id)?.name ?? t('common.none')}</Td>
                    <Td>{t('common.tour', { n: round.round_number })}</Td>
                    <Td>
                      {members.find((m) => m.id === round.beneficiary_member_id)?.full_name ??
                        t('common.none')}
                    </Td>
                    <Td>{formatDateFor(round.due_date, locale)}</Td>
                    <Td>{round.payout_amount ? formatFCFA(Number(round.payout_amount)) : t('common.none')}</Td>
                    <Td>
                      <StatusBadge status={round.status} t={t} />
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'reminders' && (
          <section className="grid gap-4 lg:grid-cols-2">
            <div className="card p-6">
              <h3 className="font-semibold text-gray-900 dark:text-slate-50">
                {t('dash.remindersTitle')}
              </h3>
              <p className="mt-1 text-sm text-gray-500 dark:text-slate-400">
                {t('dash.remindersIntro')}
              </p>

              <form action="/api/reminders/send" method="post" className="mt-4">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-cameroon-blue px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-110"
                >
                  <Mail size={16} /> {t('dash.sendAll')}
                </button>
              </form>

              <ul className="mt-6 space-y-2 text-sm text-gray-600 dark:text-slate-300">
                <li className="flex justify-between border-b border-gray-100 pb-2 dark:border-[#1e3d66]">
                  <span>{t('dash.recipients')}</span>
                  <span className="font-medium text-gray-900 dark:text-slate-50">
                    {t('dash.memberCount', { n: members.length })}
                  </span>
                </li>
                <li className="flex justify-between border-b border-gray-100 pb-2 dark:border-[#1e3d66]">
                  <span>{t('dash.channel')}</span>
                  <span className="font-medium text-gray-900 dark:text-slate-50">Email</span>
                </li>
                <li className="flex justify-between">
                  <span>{t('dash.sender')}</span>
                  <span className="font-medium text-gray-900 dark:text-slate-50">
                    {t('dash.senderVault')}
                  </span>
                </li>
              </ul>
            </div>

            <div className="card p-6">
              <h3 className="font-semibold text-gray-900 dark:text-slate-50">{t('dash.queue')}</h3>
              {rounds.length === 0 ? (
                <p className="mt-2 text-sm text-gray-500 dark:text-slate-400">
                  {t('dash.noDueDate')}
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {rounds.slice(0, 6).map((round) => (
                    <li key={round.id} className="flex items-center justify-between text-sm">
                      <span className="text-gray-700 dark:text-slate-200">
                        {t('common.tour', { n: round.round_number })} ·{' '}
                        {tontines.find((x) => x.id === round.tontine_id)?.name}
                      </span>
                      <span className="text-gray-500 dark:text-slate-400">
                        {formatDateFor(round.due_date, locale)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}

function StatCard({ icon, label, value, accent }) {
  return (
    <div className="card flex items-center gap-4 p-5">
      <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${accent}`}>{icon}</span>
      <div>
        <p className="text-xs uppercase tracking-wide text-gray-500 dark:text-slate-400">{label}</p>
        <p className="text-lg font-bold text-gray-900 dark:text-slate-50">{value}</p>
      </div>
    </div>
  )
}

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="text-gray-500 dark:text-slate-400">{label}</dt>
      <dd className="font-medium text-gray-900 dark:text-slate-50">{value}</dd>
    </div>
  )
}

function StatusBadge({ status, t }) {
  const styles = {
    active: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    collecting: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
    scheduled: 'bg-gray-100 text-gray-700 dark:bg-[#153a66] dark:text-slate-200',
    paid: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    paused: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    completed: 'bg-gray-200 text-gray-600 dark:bg-[#1d4373] dark:text-slate-200',
    cancelled: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  }

  return (
    <span
      className={`badge ${
        styles[status] ?? 'bg-gray-100 text-gray-700 dark:bg-[#153a66] dark:text-slate-200'
      }`}
    >
      {t(`status.${status}`)}
    </span>
  )
}

function Th({ children }) {
  return <th className="px-5 py-3 font-medium">{children}</th>
}

function Td({ children, className = '' }) {
  return <td className={`px-5 py-3 text-gray-700 dark:text-slate-200 ${className}`}>{children}</td>
}

function initials(value) {
  return String(value ?? '?')
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}
