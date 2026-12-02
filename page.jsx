import Link from 'next/link'
import { redirect } from 'next/navigation'
import TontineDashboard from '@/components/TontineDashboard'
import { loadDashboard } from '@/lib/supabase'
import { currentUser } from '@/lib/auth'
import { getT, getTheme } from '@/lib/prefs'

export const dynamic = 'force-dynamic'

export default async function Home({ searchParams }) {
  const params = await searchParams
  const tab = typeof params?.tab === 'string' ? params.tab : 'overview'
  const flash = typeof params?.msg === 'string' ? params.msg : null
  const isError = params?.level === 'error'

  // Sans session : aucune donnee n'est lue, on renvoie vers la connexion.
  const user = await currentUser()
  if (!user) redirect('/login')

  const data = await loadDashboard()
  const { locale, t } = await getT()
  const theme = await getTheme()

  if (!data.configured) {
    return <SetupNotice />
  }

  return (
    <main>
      <TontineDashboard
        tontines={data.tontines}
        members={data.members}
        rounds={data.rounds}
        contributions={data.contributions}
        profile={data.profile}
        userEmail={user.email}
        tab={tab}
        flash={flash}
        flashError={isError}
        locale={locale}
        theme={theme}
        t={t}
      />
    </main>
  )
}

function SetupNotice() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-6">
      <div className="card p-8">
        <h1 className="text-2xl font-bold text-gray-900">TontineManager CM</h1>
        <p className="mt-2 text-sm text-gray-600">
          L&#39;application est déployée, mais la connexion à la base n&#39;est pas encore amorcée.
        </p>
        <p className="mt-4 text-sm text-gray-600">
          Renseignez sur l&#39;hébergeur les deux variables d&#39;amorçage :
        </p>
        <ul className="mt-3 space-y-1 rounded-lg bg-gray-50 p-4 font-mono text-xs text-gray-700">
          <li>SUPABASE_URL</li>
          <li>SUPABASE_PUBLISHABLE_KEY</li>
        </ul>
        <p className="mt-4 text-xs text-gray-500">
          Les secrets applicatifs (clé Resend, tokens WhatsApp/Telegram) restent dans Supabase
          Vault et ne transitent jamais par un fichier de configuration.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex rounded-xl bg-cameroon-blue px-4 py-2.5 text-sm font-semibold text-white"
        >
          Aller à la connexion
        </Link>
      </div>
    </main>
  )
}
