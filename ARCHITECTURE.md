# Architecture

## Composants

1. **Next.js App Router** sert l’interface et les routes serveur.
2. **Supabase Auth** gère les utilisateurs, sessions et refresh tokens.
3. **PostgreSQL + RLS** stocke les données et cloisonne l’accès par tontine.
4. **Edge Function `login-identifier`** résout un téléphone/e-mail vers l’e-mail Auth puis appelle `signInWithPassword`.
5. **Storage `payment-proofs`** conserve les preuves de paiement dans un bucket privé.
6. **Vercel** compile et héberge l’application.

## Flux de connexion

```text
Navigateur → /functions/v1/login-identifier
           → resolve_auth_email (service_role)
           → auth.signInWithPassword
           → session Supabase
           → supabase.auth.setSession
           → /tableau-de-bord
```

## Flux financier

```text
Génération des cotisations
  → déclaration de paiement (pending)
  → vérification administrateur/trésorier
  → confirmation
  → mise à jour de la cotisation
  → transaction créditrice
  → notification + audit

Distribution programmée
  → vérification du solde
  → distribution completed
  → transaction débitrice
  → notification + audit
```
