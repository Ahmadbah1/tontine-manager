# Correspondance fonctionnalités → code → Supabase

| Fonctionnalité | Interface | Données / fonction |
|---|---|---|
| Inscription | `components/AuthForm.jsx` | `auth.signUp`, trigger `handle_new_user` |
| Connexion téléphone/e-mail | `components/AuthForm.jsx` | Edge Function `login-identifier`, `resolve_auth_email` |
| Tableau de bord | `app/tableau-de-bord/page.jsx` | `profiles`, `group_members`, `contributions`, `distributions`, `transactions` |
| Création de tontine | `components/CreateGroupForm.jsx` | `create_tontine` |
| Adhésion | `components/JoinGroupForm.jsx` | `join_tontine`, `invitations` |
| Gestion des membres | `components/GroupManager.jsx` | `update_member` |
| Tirage au sort | `components/GroupManager.jsx` | `shuffle_rotation` |
| Génération des cotisations | `components/GroupManager.jsx` | `generate_contributions` |
| Déclaration de paiement | `components/GroupManager.jsx` | `declare_payment`, Storage `payment-proofs` |
| Validation/rejet | `components/GroupManager.jsx` | `review_payment` |
| Distribution | `components/GroupManager.jsx` | `create_distribution`, `complete_distribution` |
| Notifications | `components/NotificationsList.jsx` | `notifications` |
| Historique CSV | `app/api/history/route.js` | `transactions` |
| Profil | `components/ProfileForm.jsx` | `profiles`, `auth.updateUser` |

## Rôles

- **Admin** : gère les membres, invitations, tirage au sort et finances.
- **Trésorier** : valide les paiements et gère les distributions.
- **Membre** : consulte ses tontines et déclare ses paiements.
