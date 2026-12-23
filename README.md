# CY-BUSINESS

Application Next.js regroupant la vitrine CY-BUSINESS, la plateforme CY-TRADE AFRICA (mise en relation des commerçants, producteurs et livreurs) et l’agence CY-rent.

## Pré-requis

- Node.js 20.9 ou supérieur
- Un projet Supabase

## Installation locale

```bash
npm ci
cp .env.example .env.local
```

Renseignez `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` dans `.env.local`, puis démarrez l’application :

```bash
npm run dev
```

L’application est disponible sur <http://localhost:3000>.

## Préparer Supabase

1. Exécutez [`supabase/schema.sql`](./supabase/schema.sql) dans le SQL Editor de votre projet Supabase.
2. Dans **Authentication → Providers → Email**, désactivez la confirmation d’adresse e-mail.
3. Créez les comptes depuis l’application. Les rôles producteur et livreur nécessitent une activation par l’administration.
4. Le rôle admin doit être attribué manuellement dans la base ; il ne peut pas être choisi à l’inscription.
5. Un compte admin actif peut consulter, créer, modifier et supprimer les données des tables de l’application. Les mots de passe et les secrets Supabase restent hors de son accès.

Pour appliquer ces droits à une installation existante, exécutez [`supabase/admin_full_access.sql`](./supabase/admin_full_access.sql) dans le SQL Editor Supabase.

Pour activer la création des commandes, l’annulation sécurisée, l’accès relais et le retour à l’état « commission due » après rejet, exécutez ensuite [`supabase/workflow_features.sql`](./supabase/workflow_features.sql) dans le SQL Editor Supabase. Ce script doit être appliqué une fois au projet distant après `schema.sql`.

Pour activer les annonces de la page CY-rent, exécutez [`supabase/cy_rent.sql`](./supabase/cy_rent.sql) dans le SQL Editor Supabase après `schema.sql`. Les visiteurs peuvent lire les logements publiés ; seul un compte administrateur actif peut ajouter ou supprimer des annonces et téléverser des photos. Le tableau de bord est disponible sur `/cy-rent/admin` et depuis le tableau de bord admin CY-TRADE.

La création de comptes par admin/relais et la réinitialisation de PIN nécessitent `SUPABASE_SERVICE_ROLE_KEY` dans l’environnement serveur (`.env.local` et les variables Vercel). Cette clé n’est utilisée que dans les Server Actions et ne doit jamais être préfixée par `NEXT_PUBLIC_` ni envoyée au navigateur.

N’ajoutez jamais une vraie clé `service_role` ou un fichier `.env.local` au dépôt. La clé publishable configurée par l’application est destinée au client ; les accès ordinaires restent contrôlés par RLS.

## Vérifications et production

```bash
npm run typecheck
npm run build
npm start
```

Voir [`PROJECT.md`](./PROJECT.md) pour le périmètre fonctionnel et les règles métier du projet.
