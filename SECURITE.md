# Sécurité

- RLS activée sur les 12 tables publiques.
- Accès en lecture limité aux tontines dont l’utilisateur est membre actif.
- Écritures financières réalisées via des fonctions `SECURITY DEFINER` contrôlées.
- Anti-surpaiement à la déclaration et à la confirmation.
- Verrouillage des lignes pour sérialiser les distributions.
- Un administrateur ne peut pas modifier son propre rôle/statut via `update_member`.
- `resolve_auth_email` est exécutable uniquement par `service_role`.
- Le bucket `payment-proofs` est privé et limité aux formats autorisés.
- Les colonnes modifiables de `profiles` et `notifications` sont restreintes.
- Les exports CSV neutralisent les débuts de formule (`=`, `+`, `@`, `-`).

## Secrets

Ne jamais committer :

- `SUPABASE_SERVICE_ROLE_KEY`
- mots de passe
- clés privées
- fichiers `.env.local`

La clé `sb_publishable_...` est une clé publique destinée au navigateur.
