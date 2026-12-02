# Guide de déploiement — de zéro à un site en ligne

Ce document suit les étapes dans l'ordre. Comptez **20 minutes** la première
fois, dont 10 pour créer la base.

---

## Étape 0 — Ce dont vous avez besoin

| Élément | Où | Coût |
|---|---|---|
| Compte GitHub | github.com | gratuit |
| Compte Vercel | vercel.com | gratuit |
| Projet Supabase | supabase.com | gratuit |
| Compte Resend *(facultatif)* | resend.com | gratuit jusqu'à 3 000 emails/mois |

---

## Étape 1 — Créer la base Supabase

1. <https://supabase.com/dashboard> → **New project**
2. Nom : `tontine-manager-cm`. Région : la plus proche (`eu-west` ou `eu-central`
   pour le Cameroun ; `af-south-1` si disponible).
3. Notez le **mot de passe de la base** (il ne resservira pas ici, mais gardez-le).
4. Attendez la fin du provisionnement (1 à 2 minutes).

### 1.1 Exécuter le schéma

1. Menu de gauche → **SQL Editor** → **New query**
2. Ouvrez `schema.sql`, copiez **tout** le contenu
3. Collez, puis **Run**

Résultat attendu : `Success. No rows returned`. Si une erreur apparaît, elle
indique la ligne fautive — dans ce cas, vérifiez que vous avez copié le fichier
en entier.

### 1.2 Vérifier la création

Menu **Table Editor** : vous devez voir dix tables —

```
app_settings   audit_log     contributions  invitations   members
notifications  payouts       tontine_members tontine_rounds tontines
```

Puis **Database → Functions** : vingt-quatre fonctions, dont `record_payment`,
`generate_schedule`, `record_payout`.

### 1.3 Récupérer les clés

**Project Settings → API** :

| Champ de la console | Variable à créer | Remarque |
|---|---|---|
| Project URL | `SUPABASE_URL` | ex. `https://abcd.supabase.co` |
| `anon` ou `publishable` | `SUPABASE_PUBLISHABLE_KEY` | publique |
| `service_role` | `SUPABASE_SERVICE_ROLE_KEY` | **secrète** |

> La clé `service_role` donne un accès total à la base. Elle ne doit apparaître
> ni dans une capture d'écran, ni dans un dépôt public, ni dans un message.

### 1.4 Réglage de l'authentification

**Authentication → Providers → Email** :

- **Enable Email provider** : activé
- **Confirm email** : **désactivé**

Pourquoi désactivé : l'application gère elle-même la confirmation par code
(voir `src/lib/mail.js`). Laisser Supabase confirmer de son côté créerait un
double mécanisme et un plafond d'envoi (quelques messages par heure).

**Authentication → URL Configuration** :

- **Site URL** : l'adresse finale du site (ex. `https://tontine-manager-cm.vercel.app`)
- **Redirect URLs** : ajoutez `https://votre-domaine/**` et `http://localhost:3000/**`

---

## Étape 2 — Mettre le code sur GitHub

```bash
cd tontine-manager-cm-app

git init
git add .
git commit -m "TontineManager CM — version initiale"

# Créez un dépôt vide sur github.com (sans README ni .gitignore)
git remote add origin https://github.com/VOTRE-COMPTE/tontine-manager-cm.git
git branch -M main
git push -u origin main
```

### Contrôle avant de pousser

```bash
git ls-files | grep -i env
```

Vous devez voir **`​.env.example`** uniquement. Si `.env.local` apparaît, il a été
ajouté par erreur :

```bash
git rm --cached .env.local
git commit -m "Retrait du fichier de secrets"
```

---

## Étape 3 — Déployer sur Vercel

1. <https://vercel.com/new> → **Import Git Repository**
2. Autorisez Vercel à lire votre compte GitHub si demandé
3. Sélectionnez `tontine-manager-cm` → **Import**
4. **Framework Preset** : Next.js (détecté)
5. **Root Directory** : laisser vide (le dépôt est déjà le projet)
6. **Build and Output Settings** : ne rien changer
7. **Environment Variables** — ajoutez une par une :

```
SUPABASE_URL                 = https://VOTRE-PROJET.supabase.co
SUPABASE_PUBLISHABLE_KEY     = sb_publishable_...
SUPABASE_SERVICE_ROLE_KEY    = eyJhbGciOi...
APP_URL                      = https://VOTRE-PROJET.vercel.app
PLATFORM_ADMIN_EMAILS        = votre-adresse@example.cm
```

Optionnel, pour l'envoi d'emails :

```
RESEND_API_KEY               = re_...
MAIL_FROM                    = TontineManager CM <no-reply@votre-domaine.cm>
```

8. **Deploy** — comptez 1 à 2 minutes.

> **`APP_URL`** est indispensable : c'est l'adresse utilisée pour construire les
> liens d'invitation et les redirections après connexion. Sans elle,
> l'application déduit l'adresse des en-têtes du proxy — cela fonctionne sur
> Vercel, mais reste fragile derrière un autre proxy.

---

## Étape 4 — Premiers pas sur le site

### 4.1 Créer votre compte

1. Ouvrir `https://VOTRE-PROJET.vercel.app`
2. Vous êtes redirigé vers `/login`
3. Onglet **Créer un compte** → email, nom, mot de passe (8 caractères minimum)

Ce qui se passe ensuite dépend de la configuration email :

- **Aucun canal email** → vous êtes connecté immédiatement, sans code.
- **Canal configuré** → un code à six chiffres part par email ; saisissez-le.

### 4.2 Créer votre première tontine

1. **Nouvelle tontine** → nom, montant, périodicité (30 jours par défaut),
   date de départ
2. Vous devenez **organisateur** de ce groupe
3. Ajoutez les membres via **Inviter** — chacun reçoit un lien

### 4.3 Tester le cycle complet

```
Créer la tontine
      ↓
Inviter 3 membres (récupérer les liens)
      ↓
« Distributions » → Tirage au sort → Calendrier généré
      ↓
« Caisse » → encaisser la cotisation de chaque membre → reçus PDF
      ↓
« Distributions » → verser la cagnotte au bénéficiaire du tour 1
      ↓
Le bénéficiaire se connecte et confirme la réception
      ↓
Tour 2 passe automatiquement en « collecte »
```

### 4.4 Tableau de bord du diagnostic

Connectez-vous avec l'adresse listée dans `PLATFORM_ADMIN_EMAILS`, puis ouvrez :

```
https://VOTRE-PROJET.vercel.app/api/vault
```

```json
{
  "ok": true,
  "mail": { "channel": null, "configured": false },
  "signup": { "activation": "auto", "self_verification": true },
  "vault": { "available": true },
  "app_url": "https://votre-projet.vercel.app"
}
```

- `activation: "auto"` — pas de canal email, les comptes s'activent seuls.
- `activation: "code"` — un canal existe, le code de confirmation est exigé.

---

## Étape 5 — Facultatif : activer les emails

Sans email, l'application fonctionne (comptes auto-activés, invitations par lien).
Vous perdez deux choses : le code de confirmation à l'inscription, et les rappels
par email.

### Option Resend (3 000 emails/mois gratuits)

1. <https://resend.com> → **Sign up**
2. **API Keys → Create API Key** → nom `tontine-cm`, permission *Sending*
3. Copiez la clé (`re_...`)
4. **Domains → Add Domain** si vous possédez un domaine, sinon utilisez
   `onboarding@resend.dev` (envoi limité à votre propre adresse email)

Sur Vercel : **Settings → Environment Variables** → ajoutez

```
RESEND_API_KEY = re_...
MAIL_FROM      = TontineManager CM <onboarding@resend.dev>
```

Puis **Deployments → ⋯ → Redeploy** pour prendre en compte les variables.

### Option Gmail

1. Validation en deux étapes activée sur le compte Google
2. <https://myaccount.google.com/apppasswords> → créez `TontineManager`
3. Copiez les 16 caractères

```
GMAIL_USER          = votre-compte@gmail.com
GMAIL_APP_PASSWORD  = abcd efgh ijkl mnop
```

> Gmail limite à environ 500 envois par jour et peut marquer les messages comme
> indésirables. Resend est préférable pour un usage réel.

### Vérification

Après redéploiement, `/api/vault` doit afficher
`"mail": { "channel": "resend", "configured": true }` et
`"activation": "code"`.

---

## Étape 6 — Nom de domaine personnalisé (facultatif)

1. Vercel → votre projet → **Settings → Domains → Add**
2. Saisissez `tontines.mondomaine.cm`
3. Chez votre registrar, créez l'enregistrement indiqué
   (généralement `CNAME` vers `cname.vercel-dns.com`)
4. Une fois le domaine validé, **mettez à jour `APP_URL`** avec la nouvelle
   adresse, puis redéployez
5. Dans Supabase → **Authentication → URL Configuration**, mettez aussi à jour
   la *Site URL*

---

## Étape 7 — Rappels automatiques (facultatif)

L'envoi manuel se fait depuis l'interface (« Rappels » → Envoyer). Pour un envoi
quotidien automatique :

```bash
# Installer la CLI Supabase si nécessaire
npm install -g supabase

supabase login
supabase link --project-ref VOTRE_REF_PROJET

supabase functions deploy send-reminders
supabase secrets set RESEND_API_KEY=re_...
supabase secrets set MAIL_FROM="TontineManager <no-reply@votre-domaine.cm>"
```

Puis dans le dashboard : **Edge Functions → send-reminders → Schedules →
Add schedule** → `every day at 08:00`.

---

## Étape 8 — Sauvegardes

**Supabase → Database → Backups** : les sauvegardes quotidiennes sont incluses
dans l'offre gratuite (rétention 7 jours). Pour un usage réel :

1. Activez **Point-in-Time Recovery** (offre payante) si les montants sont
   importants
2. Ou exportez régulièrement :

```bash
pg_dump "postgresql://postgres:[MOT_DE_PASSE]@db.VOTRE-PROJET.supabase.co:5432/postgres" \
  --no-owner --no-acl -f sauvegarde_$(date +%F).sql
```

---

## Mettre à jour le site

```bash
# Modifier le code, puis
git add .
git commit -m "Description du changement"
git push
```

Vercel redéploie automatiquement à chaque `push` sur `main`.

Si le schéma change, exécutez les nouvelles instructions SQL dans Supabase
**avant** de pousser le code qui en dépend.

---

## Liste de contrôle finale

- [ ] `schema.sql` exécuté sans erreur
- [ ] Dix tables visibles dans Table Editor
- [ ] `Confirm email` désactivé dans Supabase
- [ ] Dépôt GitHub créé, `.env.local` absent du dépôt
- [ ] Vercel : les cinq variables obligatoires renseignées
- [ ] `APP_URL` pointe vers l'adresse réelle (pas `localhost`)
- [ ] Un compte a été créé avec succès
- [ ] Une tontine a été créée, trois membres invités
- [ ] Un encaissement a produit un reçu PDF
- [ ] Un versement a été effectué puis confirmé
- [ ] `/api/vault` répond `ok: true`
- [ ] Les trois langues et les deux thèmes fonctionnent

---

## En cas de problème

| Symptôme | Cause probable | Correction |
|---|---|---|
| `Configuration serveur incomplete` | clé Supabase absente | vérifier `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` |
| Redirection vers `localhost` | `APP_URL` absente | la renseigner, redéployer |
| « compte créé, reste à activer » | aucun canal email | `SELF_VERIFICATION=on` ou configurer Resend |
| « relation does not exist » | schéma non exécuté | relancer `schema.sql` |
| `permission denied for table` | RLS bloque l'action | vérifier que le membre appartient bien à la tontine |
| Page blanche au premier chargement | build incomplet | Vercel → Deployments → vérifier les logs |
| Le lien d'invitation mène à une 404 | jeton expiré (30 jours) | réinviter le membre |

---

## Coûts réels

| Poste | Offre gratuite | Au-delà |
|---|---|---|
| Vercel | 100 Go de bande passante/mois | 20 $/mois |
| Supabase | 500 Mo de base, 50 000 utilisateurs actifs | 25 $/mois |
| Resend | 3 000 emails/mois | 20 $/mois |

Pour une tontine de 10 à 200 membres, l'offre gratuite suffit largement.
