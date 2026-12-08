# TontineManager CM — V2

Application de gestion des tontines et cotisations au Cameroun.

## Stack

- Next.js 15.5.29 (App Router)
- React 19.2.0
- Tailwind CSS 3
- Supabase Auth + PostgreSQL 17 + Storage + RLS
- Edge Function Deno pour la connexion par téléphone ou e-mail
- Vercel pour l’hébergement

## Démarrage local

```bash
npm install
cp .env.example .env.local
npm run dev
```

Ouvrir http://localhost:3000.

## Structure

- `app/` : pages App Router et route API CSV
- `components/` : formulaires et interface de gestion
- `lib/supabase/` : clients Supabase navigateur et serveur
- `middleware.js` : rafraîchissement de session
- `supabase/migrations/` : schéma, RLS et fonctions métier
- `supabase/functions/login-identifier/` : connexion par identifiant
- `docs/` : architecture, fonctionnalités et guides Supabase/Vercel

## Supabase

Projet actuel : `ytkhhjmknufbgkuzsnok`

URL : https://ytkhhjmknufbgkuzsnok.supabase.co

Appliquer les migrations dans l’ordre :

```bash
supabase link --project-ref ytkhhjmknufbgkuzsnok
supabase db push
supabase functions deploy login-identifier --no-verify-jwt
```

Configurer ensuite Auth :

- Site URL : `https://tontine-manager-v2.vercel.app`
- Redirect URLs : `https://tontine-manager-v2.vercel.app/**`
- E-mail activé, confirmations automatiques
- Téléphone Auth externe désactivé (le téléphone est un identifiant applicatif)
- JWT : 3600 secondes
- Rotation des refresh tokens activée, réutilisation : 10 secondes

## Vercel

Projet actuel : `prj_zUlvU1RZBcQ3IMNwEcqHscJXm8dJ`

Domaine : https://tontine-manager-v2.vercel.app

Variables requises :

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_APP_NAME`

Après avoir créé le dépôt GitHub manuellement, connecter le dépôt au projet Vercel existant depuis **Settings → Git**.

## Fonctionnalités

- Inscription avec téléphone camerounais et e-mail facultatif
- Connexion par téléphone ou e-mail
- Tableau de bord financier
- Création de tontines et adhésion par code ou jeton
- Rôles administrateur, trésorier et membre
- Génération des cotisations
- Paiements partiels et preuves
- Validation/rejet des paiements
- Calendrier, ordre de passage et tirage au sort
- Distributions et solde disponible
- Notifications et journal d’audit
- Export CSV

## Important

La plateforme est un outil de gestion et de suivi. Elle ne conserve pas les fonds des membres et n’exécute aucune transaction Mobile Money automatique sans intégration à un prestataire agréé.
