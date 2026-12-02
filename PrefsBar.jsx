'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Languages, Monitor, Moon, Sun } from 'lucide-react'

/**
 * Sélecteur de langue et de thème.
 *
 * Les deux réglages sont écrits dans un cookie par une route serveur : la page se
 * recharge, et le serveur rend immédiatement la bonne langue et la bonne palette.
 * Aucun texte ne « flashe » dans une autre langue au chargement.
 */
export default function PrefsBar({ locale, theme, labels = {}, compact = false }) {
  const pathname = usePathname()
  const [mounted, setMounted] = useState(false)
  const [systemDark, setSystemDark] = useState(false)
  const [currentTheme, setCurrentTheme] = useState(theme)

  useEffect(() => {
    setMounted(true)
    setCurrentTheme(theme)
  }, [theme])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    setSystemDark(mq.matches)
    const onChange = (e) => setSystemDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Applique le thème immédiatement quand on change le sélecteur (system inclus).
  useEffect(() => {
    if (!mounted) return
    const dark = currentTheme === 'dark' || (currentTheme === 'system' && systemDark)
    document.documentElement.classList.toggle('dark', dark)
  }, [currentTheme, systemDark, mounted])

  const next = pathname || '/'
  const isDark = currentTheme === 'dark' || (currentTheme === 'system' && systemDark)

  const baseBtn =
    'inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 transition hover:bg-gray-50 dark:border-[#2a4d7d] dark:bg-[#0f2a4d] dark:text-slate-200 dark:hover:bg-[#1a4270]'
  const activeBtn =
    'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition bg-brand-600 text-white dark:bg-brand-500 dark:text-white'

  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? '' : 'justify-end'}`}>
      {/* --- Langue --- */}
      <div className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1 dark:border-[#1e3d66] dark:bg-[#0f2a4d]">
        <span className="px-1.5 text-gray-400 dark:text-slate-500" title={labels.language}>
          <Languages size={14} />
        </span>
        {['fr', 'en', 'pcm'].map((code) => (
          <form key={code} action="/api/prefs/locale" method="post">
            <input type="hidden" name="locale" value={code} />
            <input type="hidden" name="next" value={next} />
            <button
              type="submit"
              aria-current={locale === code ? 'true' : undefined}
              className={locale === code ? activeBtn : baseBtn}
              title={
                code === 'fr' ? 'Français' : code === 'en' ? 'English' : 'Cameroonian Pidgin'
              }
            >
              {code === 'fr' ? 'FR' : code === 'en' ? 'EN' : 'PCM'}
            </button>
          </form>
        ))}
      </div>

      {/* --- Thème --- */}
      <div className="flex items-center gap-1 rounded-xl border border-gray-200 bg-white p-1 dark:border-[#1e3d66] dark:bg-[#0f2a4d]">
        {[
          { value: 'light', icon: <Sun size={14} />, label: labels.themeLight ?? 'Clair' },
          { value: 'dark', icon: <Moon size={14} />, label: labels.themeDark ?? 'Sombre' },
          { value: 'system', icon: <Monitor size={14} />, label: labels.themeSystem ?? 'Système' },
        ].map((option) => (
          <form key={option.value} action="/api/prefs/theme" method="post">
            <input type="hidden" name="theme" value={option.value} />
            <input type="hidden" name="next" value={next} />
            <button
              type="submit"
              title={option.label}
              aria-label={option.label}
              aria-current={currentTheme === option.value ? 'true' : undefined}
              className={`${currentTheme === option.value ? activeBtn : baseBtn} !px-2`}
            >
              {option.icon}
            </button>
          </form>
        ))}
      </div>
    </div>
  )
}
