# Supabase — guide de reproduction

## Identifiants du projet actuel

- Nom : `tontine-manager-v2`
- Ref : `ytkhhjmknufbgkuzsnok`
- Région : `eu-central-1`
- PostgreSQL : 17
- URL : https://ytkhhjmknufbgkuzsnok.supabase.co

## Migrations

Les fichiers de `supabase/migrations/` doivent être appliqués dans l’ordre :

1. `20261207181812_init_tontine_manager_v2.sql`
2. `20261207181930_add_generate_contributions.sql`
3. `20261207183006_make_profile_phone_optional.sql`
4. `20261207183719_harden_financial_flows_and_invitations.sql`

## Tables

`profiles`, `groups`, `group_members`, `contributions`, `payments`, `payment_proofs`, `distributions`, `notifications`, `transactions`, `rules`, `audit_logs`, `invitations`.

## Fonctions métier

- `create_tontine`
- `join_tontine`
- `update_member`
- `shuffle_rotation`
- `generate_contributions`
- `declare_payment`
- `review_payment`
- `create_distribution`
- `complete_distribution`
- `create_invitation`
- `resolve_auth_email` (service_role uniquement)

## Storage

Bucket privé `payment-proofs` :

- JPEG, PNG, WebP, PDF
- 5 Mo maximum
- Préfixe utilisateur obligatoire : `{user_id}/{group_id}/...`

## Edge Function

Déploiement :

```bash
supabase functions deploy login-identifier --no-verify-jwt
```

Variables automatiques disponibles dans Supabase Edge Functions :

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

Ne jamais exposer `SUPABASE_SERVICE_ROLE_KEY` dans le navigateur ou GitHub.
