# Vercel — guide de branchement GitHub

## Projet actuel

- Nom : `tontine-manager-v2`
- ID : `prj_zUlvU1RZBcQ3IMNwEcqHscJXm8dJ`
- Équipe : `team_pwx913088X55ZJ0jGuEOmg2V`
- Framework : Next.js
- Build : `npm run build`
- Sortie : `.next`
- Node : `26.x`
- Domaine : https://tontine-manager-v2.vercel.app
- Dernier déploiement réussi : `dpl_FsJkpAw6aJRjcGR18WcVffrVef23`

## Variables d’environnement

Créer les variables pour Production, Preview et Development :

| Nom | Valeur actuelle |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://ytkhhjmknufbgkuzsnok.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_NwMxVQibwECGha3G2wbjCw_pR3z8Mv1` |
| `NEXT_PUBLIC_APP_NAME` | `TontineManager CM` |

## Connecter le dépôt GitHub manuel

1. Créer un nouveau dépôt GitHub.
2. Y envoyer le contenu de cette archive à la racine.
3. Dans Vercel, ouvrir le projet `tontine-manager-v2`.
4. Aller dans **Settings → Git**.
5. Connecter le dépôt GitHub.
6. Choisir la branche `main` comme branche de production.
7. Lancer un déploiement.

Le fichier `vercel.json` décrit le framework et les commandes. Les variables du projet existant sont conservées.
