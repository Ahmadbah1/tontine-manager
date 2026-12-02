# TontineManager CM

Gestion de tontines et de cotisations au Cameroun.
Application web complète : suivi des groupes, caisse, tirage au sort, versements
des cagnottes, reçus PDF et rappels.

**Trois langues** — français académique, anglais académique, pidgin camerounais.
**Deux thèmes** — clair, sombre, plus le suivi du réglage système.

---

## 1. Ce que fait l'application

| Fonction | Détail |
|---|---|
| **Groupes (tontines)** | Nom, montant de cotisation, périodicité, date de départ, statut |
| **Membres** | Fiche indépendante du compte de connexion ; code `MBR-XXXXXX` |
| **Invitations** | Lien à usage unique, valable 30 jours. Aucun email nécessaire pour le membre invité |
| **Tirages** | Ordre de passage tiré au sort, calendrier des tours généré automatiquement |
| **Caisse** | Encaissements avec reçu numéroté ; annulation tracée, jamais de suppression |
| **Distributions** | Versement de la cagnotte bloqué tant que le bénéficiaire n'a pas cotisé ; confirmation ou refus par le bénéficiaire |
| **Reçus PDF** | Générés sans dépendance externe, téléchargeables |
| **Rappels** | Aperçu des échéances, envoi par email, journal des envois |
| **Journal d'audit** | Chaque changement sur un paiement, un tour ou une tontine est enregistré |

---

## 2. Démarrage rapide

### 2.1 Prérequis

- Node.js 18.17 ou plus récent
- Un projet Supabase (gratuit)

### 2.2 Créer la base

1. Ouvrir votre projet Supabase → **SQL Editor** → **New query**
2. Coller tout le contenu de `schema.sql`
3. Cliquer **Run**

Le script est idempotent : vous pouvez le relancer sans risque.

### 2.3 Configurer les variables

```bash
cp .env.example .env.local
```

Remplir au minimum :

```env
SUPABASE_URL=https://votre-projet.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...
APP_URL=http://localhost:3000
```

Les clés se trouvent dans Supabase → **Project Settings → API**.

### 2.4 Lancer

```bash
npm install
npm run dev
```

Ouvrir <http://localhost:3000>.

### 2.5 Premier compte

Sur `/login`, onglet **Créer un compte**. Le premier compte créé est un compte
membre ordinaire. Pour administrer une tontine, créez votre fiche depuis
l'application (« Nouvelle tontine » vous inscrit comme organisateur).

---

## 3. Envoi d'emails — ce qu'il faut savoir

L'application a **deux régimes d'inscription**, déterminés par la présence d'un
canal email.

### Cas A — Aucun canal configuré (par défaut)

L'inscription **fonctionne immédiatement** : le compte est créé, confirmé et la
session s'ouvre, sans code. C'est ce qui permet à une installation neuve d'être
utilisable en trois minutes.

C'est volontaire : une application de gestion de tontines ne doit pas être
bloquée parce qu'une clé d'API email manque.

### Cas B — Un canal est configuré (Resend ou Gmail)

L'inscription envoie un **code à six chiffres** par email. Le compte reste
inactif tant que le code n'est pas saisi.

### Choisir un canal

**Resend** (recommandé, 3 000 messages/mois gratuits) :

1. Compte sur <https://resend.com>
2. **API Keys → Create API Key** → copier la clé (`re_...`)
3. **Domains** → vérifier votre domaine, ou utiliser `onboarding@resend.dev`
   pour des essais (envoi limité à votre propre adresse)

```env
RESEND_API_KEY=re_...
MAIL_FROM="TontineManager CM <no-reply@votre-domaine.cm>"
```

**Gmail** (mot de passe d'application) :

1. Activer la validation en deux étapes
2. <https://myaccount.google.com/apppasswords> → créer un mot de passe (16 caractères)
3. Ce n'est **pas** le mot de passe du compte Google

```env
GMAIL_USER=vous@gmail.com
GMAIL_APP_PASSWORD=abcd efgh ijkl mnop
```

### Forcer un régime

```env
SELF_VERIFICATION=on    # toujours activer sans code
SELF_VERIFICATION=off   # toujours exiger un code
SELF_VERIFICATION=auto  # défaut : sans code seulement si aucun canal
```

### Rappels planifiés (facultatif)

L'application envoie les rappels à la demande depuis l'interface. Pour un envoi
automatique quotidien, déployez la fonction Edge fournie :

```bash
supabase functions deploy send-reminders
supabase secrets set RESEND_API_KEY=re_...
supabase secrets set MAIL_FROM="TontineManager <no-reply@votre-domaine.cm>"
```

Puis, dans le dashboard Supabase : **Edge Functions → send-reminders → Schedules
→ every day at 08:00**.

---

## 4. Mettre le projet sur GitHub

```bash
# Dans le dossier du projet
git init
git add .
git commit -m "Initialisation de TontineManager CM"

# Créez un dépôt vide sur GitHub, puis :
git remote add origin https://github.com/VOTRE-COMPTE/tontine-manager-cm.git
git branch -M main
git push -u origin main
```

Vérifiez avant de pousser que `.env.local` n'est pas suivi :

```bash
git status --short        # .env.local ne doit pas apparaître
```

---

## 5. Déployer

### Sur Vercel (le plus simple)

1. <https://vercel.com/new> → **Import Git Repository** → choisissez votre dépôt
2. Framework détecté : **Next.js** (aucune configuration à changer)
3. **Environment Variables** → ajoutez :

   | Nom | Valeur |
   |---|---|
   | `SUPABASE_URL` | `https://votre-projet.supabase.co` |
   | `SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` |
   | `SUPABASE_SERVICE_ROLE_KEY` | `eyJhbGciOi...` |
   | `APP_URL` | `https://votre-projet.vercel.app` |
   | `RESEND_API_KEY` | `re_...` *(facultatif)* |
   | `MAIL_FROM` | `Tontine <no-reply@votre-domaine.cm>` *(facultatif)* |
   | `PLATFORM_ADMIN_EMAILS` | `vous@example.cm` |

4. **Deploy**

> `APP_URL` doit correspondre à l'adresse réelle du site, sans barre finale.
> C'est elle qui construit les liens d'invitation et les redirections.
> Si vous ajoutez un domaine personnalisé, mettez-la à jour.

### Ailleurs (Netlify, Render, Railway, VPS)

Le projet est un Next.js standard :

```bash
npm install
npm run build
npm start        # port 3000 par défaut
```

Les mêmes variables d'environnement s'appliquent.

---

## 6. Vérifier que tout fonctionne

Un diagnostic est disponible à `/api/vault`, réservé aux adresses listées dans
`PLATFORM_ADMIN_EMAILS`. Connectez-vous puis ouvrez la page : elle indique le
canal email détecté et le régime d'inscription actif.

```json
{
  "ok": true,
  "mail": { "channel": "resend", "configured": true },
  "signup": { "activation": "code", "self_verification": false },
  "vault": { "available": true },
  "app_url": "https://votre-projet.vercel.app"
}
```

- `activation: "auto"` → aucun canal email, les comptes s'activent seuls.
- `activation: "code"` → un canal existe, le code est exigé.
- `activation: "bloquee"` → `SELF_VERIFICATION=off` et aucun canal : aucune
  inscription ne peut aboutir. C'est volontaire, mais à éviter.

---

## 7. Structure du dépôt

```
.
├── schema.sql                    ← toute la base, à exécuter une fois
├── package.json
├── next.config.mjs
├── tailwind.config.mjs           ← palette (bleu #034ea1, cyan #17c3fb)
├── postcss.config.mjs
├── jsconfig.json                 ← alias @/ vers src/
├── prepare.mjs                   ← préparation au build (facultatif)
├── .env.example                  ← modèle des variables
├── .gitignore
├── public/
│   ├── logo.png                  ← logo source de la palette
│   ├── icon.png
│   └── apple-icon.png
├── supabase/
│   └── functions/
│       └── send-reminders/       ← rappels quotidiens (Edge Function)
└── src/
    ├── app/
    │   ├── layout.jsx            ← langues, thèmes, métadonnées
    │   ├── page.jsx              ← tableau de bord
    │   ├── globals.css           ← variables de couleurs clair/sombre
    │   ├── login/page.jsx        ← connexion, inscription, code, mot de passe
    │   ├── caisse/page.jsx       ← encaissements
    │   ├── distributions/page.jsx← versements des cagnottes
    │   ├── tontines/new/page.jsx ← création d'un groupe
    │   ├── invitation/[token]/   ← acceptation d'un lien d'invitation
    │   ├── recus/[id]/           ← reçu PDF
    │   └── api/                  ← toutes les actions serveur
    ├── components/
    │   ├── Logo.jsx
    │   ├── PrefsBar.jsx          ← sélecteur langue + thème
    │   └── TontineDashboard.jsx
    └── lib/
        ├── auth.js               ← sessions, codes, comptes
        ├── supabase.js           ← lecture des données sous RLS
        ├── invitations.js        ← jetons, adresses techniques
        ├── mail.js               ← Resend / Gmail SMTP
        ├── email.js              ← rappels
        ├── origin.js             ← adresse publique des redirections
        ├── modeling.js           ← calculs de calendrier et d'échéances
        ├── money.js              ← montants en lettres (FCFA)
        ├── pdf.js                ← générateur PDF sans dépendance
        ├── prefs.js              ← langue et thème
        ├── i18n.js               ← fr / en / pcm
        └── vault.js              ← coffre facultatif (repli)
```

---

## 8. Sécurité — ce qui est en place

- **RLS activée sur les dix tables.** Sans session, aucune ligne n'est visible.
- **Aucune lecture applicative avec la clé service_role.** Le tableau de bord
  et les routes API passent par le client de session ; Postgres filtre les
  lignes avant que l'application ne les voie. La clé service_role ne sert qu'aux
  tâches système (création de compte, invitations, rappels).
- **Mots de passe** : jamais stockés par l'application, gérés par Supabase Auth.
- **Sessions** : cookies `httpOnly`, `secure` en production, `sameSite=lax`.
- **Paiements** : un paiement encaissé ne peut pas être modifié (déclencheur
  `guard_contribution_update`). On l'annule et on le ressaisit ; l'annulation
  est horodatée et attribuée.
- **Journal d'audit** : `audit_log` conserve l'avant et l'après de chaque
  changement sensible.
- **Jetons d'invitation** : aléatoires (52 caractères), à usage unique,
  expirant après 30 jours, révocables.

Ce qui n'est **pas** couvert : limitation de débit sur les routes publiques,
double authentification, chiffrement au repos au-delà de ce que fournit
Supabase. Pour un usage à forte valeur, ajoutez une passerelle (Cloudflare) et
activez les sauvegardes point-in-time de Supabase.

---

## 9. Dépannage

### « Le compte est bien enregistré, mais il reste à activer »

Le compte existe. Aucun code n'a pu partir : soit aucun canal n'est configuré,
soit la clé est invalide. Le message indique la cause exacte.

- Sans canal : posez `SELF_VERIFICATION=on` pour activer les comptes sans code,
  ou configurez `RESEND_API_KEY` + `MAIL_FROM`.
- Avec canal : vérifiez la clé et que `MAIL_FROM` utilise un domaine vérifié
  chez Resend.

### « Identifiant ou mot de passe incorrect »

L'identifiant accepte trois formes : adresse email, numéro camerounais
(`6XX XX XX XX` ou `+237 6XX...`) ou code membre (`MBR-XXXXXX`). Vérifiez la
forme utilisée lors de l'inscription.

### Les redirections pointent vers `localhost` en production

`APP_URL` n'est pas définie. Renseignez-la dans les variables de l'hébergeur et
redéployez.

### « Configuration serveur incomplète »

`SUPABASE_URL` ou `SUPABASE_SERVICE_ROLE_KEY` manque. La création de compte et
les invitations en ont besoin (elles passent par l'API d'administration).

---

## 10. Licence

Usage privé. Adaptez librement pour votre groupe.
