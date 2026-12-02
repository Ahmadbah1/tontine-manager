// prepare.mjs — préparation du projet avant `npm install`.
//
// Ce script est FACULTATIF. Il existe pour deux raisons :
//
//   1. Rétablir package.json et jsconfig.json si un hébergeur les a écrasés
//      (certaines plateformes régénèrent package.json au moment du build).
//   2. Compatibilité avec l'ancien mode « bundle Vault » : si DEPLOY_BUNDLE=1,
//      le code est récupéré depuis Supabase Vault. Ce mode n'est plus
//      nécessaire quand le code est sur GitHub — il est désactivé par défaut.
//
// En mode dépôt Git (le mode normal), il ne fait que vérifier la présence des
// fichiers essentiels et afficher un état clair.

import { writeFileSync, existsSync, readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'

const PKG = {
  name: 'tontine-manager-cm',
  version: '1.9.0',
  private: true,
  scripts: {
    dev: 'next dev -H 0.0.0.0',
    build: 'next build',
    start: 'next start -H 0.0.0.0',
    lint: 'next lint',
  },
  dependencies: {
    '@supabase/supabase-js': '^2.45.6',
    'lucide-react': '^0.394.0',
    next: '^14.2.35',
    react: '^18.3.1',
    'react-dom': '^18.3.1',
  },
  devDependencies: {
    autoprefixer: '^10.4.20',
    postcss: '^8.4.47',
    tailwindcss: '^3.4.13',
  },
  engines: { node: '>=18.17' },
}

const JSCONFIG = {
  compilerOptions: { baseUrl: '.', paths: { '@/*': ['./src/*'] } },
}

// --- 1. Fichiers de configuration -------------------------------------------
// On n'écrase que si le fichier a disparu ou s'il est vide/corrompu.
function ensureJson(path, value) {
  let invalid = false
  if (existsSync(path)) {
    try {
      JSON.parse(readFileSync(path, 'utf8'))
    } catch {
      invalid = true
    }
  }
  if (!existsSync(path) || invalid) {
    writeFileSync(path, JSON.stringify(value, null, 2) + '\n', 'utf8')
    console.log(`[prepare] ${path} réécrit`)
  }
}

ensureJson('package.json', PKG)
ensureJson('jsconfig.json', JSCONFIG)

// --- 2. Ancien mode bundle Vault (opt-in) -----------------------------------
if (process.env.DEPLOY_BUNDLE === '1') {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    console.error('[prepare] DEPLOY_BUNDLE=1 requiert SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY')
    process.exit(1)
  }

  const res = await fetch(url + '/rest/v1/rpc/get_app_secret', {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: 'Bearer ' + key,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ secret_name: process.env.DEPLOY_SECRET_NAME || 'deploy_bundle_2' }),
  })

  if (!res.ok) {
    console.error('[prepare] lecture du bundle impossible', res.status, await res.text())
    process.exit(1)
  }

  const b64 = String(await res.json()).trim()
  writeFileSync('.app.tgz', Buffer.from(b64, 'base64'))
  execSync('tar -xzf .app.tgz && rm -f .app.tgz', { stdio: 'inherit' })
  execSync('rm -rf .next node_modules/.cache', { stdio: 'inherit' })
  console.log('[prepare] bundle extrait (' + b64.length + ' caractères)')
} else {
  // Mode dépôt Git : nettoyage d'un éventuel cache de build, rien d'autre.
  try {
    execSync('rm -rf node_modules/.cache', { stdio: 'inherit' })
  } catch {
    // node_modules n'existe pas encore : c'est normal au premier build.
  }
  console.log('[prepare] mode dépôt Git — rien à récupérer, le code est ici')
}

// --- 3. Contrôle de présence -------------------------------------------------
const REQUIRED = [
  'src/app/layout.jsx',
  'src/app/page.jsx',
  'src/lib/auth.js',
  'src/lib/supabase.js',
  'schema.sql',
]

const missing = REQUIRED.filter((f) => !existsSync(f))
if (missing.length) {
  console.warn('[prepare] ATTENTION — fichiers manquants : ' + missing.join(', '))
} else {
  console.log('[prepare] structure du projet complète')
}
