# CY-TRADE AFRICA — PROJECT.md

> Fichier de référence pour le vibe coding (OpenCode). **Lis-le en entier avant chaque tâche.**
> En cas de doute, applique la section « Règles pour l'IA » et ne dépasse pas le périmètre de la V1.

---

## 1. Vision

**CY-TRADE AFRICA** est une plateforme B2B (PWA) qui permet aux **commerçants d'une ville** de s'approvisionner directement auprès de **fermiers, artisans et producteurs d'une autre ville**, avec livraison assurée par des **livreurs** de la plateforme.

Elle réunit : mise en relation commerciale, gestion de stock simple, logistique de livraison, suivi des commissions.

- Pays de départ : **Togo** (FCFA, Mobile Money : T-Money, Flooz).
- Langue de l'interface : **français**.
- Cible : utilisateurs parfois peu à l'aise avec le numérique → interface très simple, gros boutons, peu de texte.

## 2. Acteurs et rôles

| Rôle (`role`) | Description | Actions principales |
|---|---|---|
| `boutique` | Commerçant qui achète | Créer une demande, suivre ses commandes, annuler avant livraison |
| `producteur` | Fermier / artisan / producteur | Voir les demandes ouvertes, accepter avec un prix, gérer son stock, régler sa commission |
| `livreur` | Transporteur de la plateforme | Voir les courses de sa zone, accepter, marquer enlevé / livré |
| `relais` | Agent relais (saisit pour ceux qui n'ont pas de smartphone) | Créer des comptes, saisir des demandes au nom d'une boutique, réinitialiser un PIN |
| `admin` | Gestionnaire de la plateforme | Dashboard global, valider comptes, valider paiements/commissions, tout voir |

## 3. Parcours d'une commande (V1)

1. La **boutique** (ou un **relais** pour elle) crée une **demande** : produits, quantités, ville de livraison.
2. Les **producteurs** concernés voient la demande ouverte. **Le premier qui accepte l'obtient** (mise à jour atomique) et saisit le **prix total**.
3. La **boutique** voit le prix ; elle peut annuler tant que la livraison n'est pas lancée.
4. Une **course** (`delivery`) est créée en statut ouvert. Un **livreur** de la zone l'accepte.
5. Le livreur marque **enlevé** puis **livré** (la boutique peut confirmer la réception).
6. **Paiement manuel (option A)** : la boutique paie **directement le producteur** (Mobile Money ou espèces). Le producteur **confirme la réception** dans l'app → la **commission de 3 %** devient **due**.
7. Le producteur envoie la commission sur le Mobile Money de CY-TRADE avec le n° de commande en référence ; il la **déclare** dans l'app ; l'**admin valide** → commission **réglée**.

### Statuts de commande (`orders.status`)
`pending` → `accepted` → `in_delivery` → `delivered` → `paid` (+ `cancelled`)

### Statuts de commission (`orders.commission_status`)
`none` → `due` → `declared` → `settled`

### Statuts de course (`deliveries.status`)
`open` → `accepted` → `picked_up` → `delivered`

## 4. Modèle économique (décidé)

- **Commission : 3 %** du prix total de la commande, **payée par le producteur** (jamais par la boutique).
- **Rémunération du relais** : **200 F** (petit colis) à **500 F** (gros colis) par colis.
- Les taux et montants sont stockés dans la table `settings` (modifiables par l'admin), **jamais codés en dur**.
- Calcul de la commission **côté base de données ou serveur uniquement**, jamais côté client.

> ⚠️ **À CONFIRMER** : qui paie la **livraison** (livreur) et les **frais de relais** en V1 ? Hypothèse par défaut utilisée dans le code : le montant est **enregistré dans l'app** (`delivery_fee_fcfa`, `relay_fee_fcfa`) et **payé hors app par la boutique**. Garde ces champs modifiables par l'admin.

### Garde-fou commissions
Un producteur qui a une commission `due` depuis plus de `commission_grace_days` jours (défaut : **7**, dans `settings`) **ne peut plus accepter de nouvelles demandes** tant qu'il n'a pas réglé. Son espace affiche en permanence « Commission à régler : X F ».

## 5. Authentification (décidée)

**Numéro de téléphone + PIN**, sans OTP SMS (payant) en V1.

- Le **PIN est choisi par l'utilisateur** à l'inscription : **6 chiffres** (aligné sur le minimum par défaut de Supabase).
- Technique : on utilise l'auth **email + mot de passe** de Supabase avec un **email interne dérivé du numéro**, ex. `22879905677@users.cytrade.app` (numéro normalisé au format international sans `+`). L'utilisateur ne voit jamais cet email.
- Dans Supabase : **désactiver « Confirm email »** (Auth → Providers → Email).
- Formulaire : champ numéro (avec indicatif +228 par défaut) + PIN en champ numérique masqué.
- **Compte créé par un relais** : l'app génère un **PIN temporaire** ; `profiles.must_change_pin = true` → à la première connexion, l'utilisateur est obligé de choisir son propre PIN.
- **PIN oublié** : l'admin ou le relais génère un nouveau PIN temporaire (route serveur avec la clé `service_role`).
- **Anti-force-brute** : blocage temporaire (ex. 10 min) après **5 échecs** consécutifs (compteur côté serveur).
- Les comptes `producteur` et `livreur` créés en autonomie démarrent avec `is_active = false` et sont **validés par l'admin**. Les `boutique` sont actifs immédiatement.
- Le rôle `admin` n'est **jamais** auto-attribuable : il se définit manuellement en base.

## 6. Stack technique

- **Next.js** (App Router) + **TypeScript** + **Tailwind CSS**
- **Supabase** : Postgres, Auth, **Row Level Security (RLS)**, Realtime (nouvelles demandes/courses), Storage (photos, preuves)
- **PWA** : `manifest.json` + service worker simple (ou Serwist), icônes fournies
- **GitHub** → déploiement **Vercel**
- Bibliothèques : `@supabase/ssr`, `lucide-react` (icônes), `zod` (validation). Rien d'autre sans raison.

### Variables d'environnement (Vercel + `.env.local`)
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=   # SERVEUR UNIQUEMENT, jamais exposée au client
```

### Structure des routes (une seule app, espaces par rôle)
```
/                  → vitrine CY-BUSINESS et redirection vers ses services
/cy-trade          → connexion / inscription CY-TRADE, numéro + PIN
/cy-rent           → vitrine et logements CY-rent
/cy-rent/admin     → gestion des logements (admin actif)
/boutique/...      → accueil, nouvelle demande, mes commandes, profil
/producteur/...    → demandes ouvertes, mes commandes, stock, commissions, profil
/livreur/...       → courses disponibles, mes courses, gains, profil
/relais/...        → saisir une demande, comptes, commandes, profil
/admin/...         → dashboard, commandes, utilisateurs, paiements/commissions
```
Chaque espace est protégé par un contrôle de rôle (middleware + RLS).

## 7. Base de données (schéma de départ)

> Toutes les tables ont **RLS activée**. Montants en **entiers FCFA** (`integer`), jamais en décimal.

```sql
-- Types
create type user_role as enum ('boutique','producteur','livreur','relais','admin');
create type order_status as enum ('pending','accepted','in_delivery','delivered','paid','cancelled');
create type commission_status as enum ('none','due','declared','settled');
create type delivery_status as enum ('open','accepted','picked_up','delivered');
create type package_size as enum ('small','large');
create type pay_method as enum ('tmoney','flooz','cash');
create type pay_kind as enum ('order_payment','commission');
create type pay_status as enum ('declared','confirmed','rejected');

-- Profils (1 ligne par utilisateur auth)
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  phone text unique not null,
  full_name text not null,
  role user_role not null,
  city text,
  zone text,                       -- zone de livraison (livreur) / zone d'activité
  is_active boolean not null default false,
  must_change_pin boolean not null default false,
  created_by uuid references profiles(id),   -- relais qui a créé le compte
  created_at timestamptz not null default now()
);

-- Paramètres modifiables par l'admin
create table settings (
  key text primary key,
  value text not null
);
-- valeurs initiales : commission_rate=0.03, relay_fee_small=200, relay_fee_large=500, commission_grace_days=7

-- Stock simple du producteur
create table stock_items (
  id uuid primary key default gen_random_uuid(),
  producer_id uuid not null references profiles(id),
  name text not null,
  unit text not null default 'kg',
  quantity numeric not null default 0,
  unit_price_fcfa integer,
  is_available boolean not null default true,
  photo_url text,
  created_at timestamptz not null default now()
);

-- Demandes / commandes
create table orders (
  id uuid primary key default gen_random_uuid(),
  order_no text unique not null,            -- ex. CYT-000123
  boutique_id uuid not null references profiles(id),
  entered_by uuid references profiles(id),  -- relais qui a saisi pour la boutique
  producer_id uuid references profiles(id), -- null tant que personne n'a accepté
  delivery_city text not null,
  notes text,
  total_fcfa integer,                       -- fixé par le producteur à l'acceptation
  commission_fcfa integer,                  -- calculé : round(total * commission_rate)
  commission_status commission_status not null default 'none',
  status order_status not null default 'pending',
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  paid_at timestamptz
);

create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_name text not null,
  quantity numeric not null,
  unit text not null default 'kg'
);

-- Courses de livraison
create table deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid unique not null references orders(id),
  livreur_id uuid references profiles(id),
  relais_id uuid references profiles(id),
  package package_size not null default 'small',
  delivery_fee_fcfa integer,
  relay_fee_fcfa integer,
  status delivery_status not null default 'open',
  accepted_at timestamptz,
  delivered_at timestamptz
);

-- Paiements enregistrés (V1 : tout est déclaré/validé manuellement)
create table payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  kind pay_kind not null,
  amount_fcfa integer not null,
  method pay_method not null,
  tx_ref text,                              -- n° de transaction Mobile Money
  proof_url text,                           -- capture d'écran (Storage)
  status pay_status not null default 'declared',
  declared_by uuid not null references profiles(id),
  confirmed_by uuid references profiles(id),
  created_at timestamptz not null default now()
);
```

### Règles RLS (principe)
- `profiles` : chacun lit/modifie **son** profil (sans changer `role`, `is_active`) ; `admin` lit tout ; `relais` lit les comptes qu'il a créés.
- `orders` : la boutique voit les siennes ; le producteur voit **les demandes `pending` + les siennes** ; le livreur voit celles liées à ses courses ; `admin` voit tout.
- **Acceptation par le producteur** = fonction SQL/RPC atomique : `update orders set producer_id = auth.uid() ... where id = $1 and producer_id is null` (échoue si déjà pris) + vérification du garde-fou commission.
- `deliveries` : `open` visibles aux livreurs actifs de la zone ; un livreur ne modifie que ses courses.
- `payments` : lecture par les parties concernées ; **seul `admin` peut passer en `confirmed`**.
- Le calcul de `commission_fcfa` et les transitions de statut passent par des **fonctions serveur/RPC**, pas par des updates libres du client.
- **Teste chaque politique avec un compte de chaque rôle** avant de continuer.

## 8. Dashboard admin (`/admin`) — « gestion globale »

Cinq chiffres clés en haut (cartes simples), puis listes :
- Commandes du jour (par statut) et en cours
- **Commissions** : dues / déclarées à valider / encaissées (total et par producteur, avec ancienneté)
- **Comptes à valider** (producteurs, livreurs)
- **Paiements à vérifier** (bouton « Marquer comme reçu » / « Rejeter »)
- Utilisateurs : recherche par nom/numéro, activer/désactiver, **générer un PIN temporaire**
- Réglages : taux de commission, frais de relais, délai de grâce

Pas de graphiques complexes en V1 : chiffres et listes lisibles d'abord.

## 9. Design / UI

### Identité visuelle
- **Couleurs principales : bleu océan profond, blanc et noir.**
  - Bleu principal : `#0F4C75` · Bleu foncé (hover/pressed) : `#08324A` · Bleu très clair (fonds) : `#E8F3FA`
  - Fond : `#FFFFFF` · Surfaces : `#F7F7F7` · Bordures : `#EAEAEA`
  - Texte : `#111111` · Texte secondaire : `#6B6B6B`
  - Couleurs d'état (succès/erreur) utilisées **uniquement** pour les badges de statut, de façon discrète.
- **Logo** : utiliser le SVG vectoriel fourni tel quel, sans le retaper ni le recolorer ; le logo conserve donc ses couleurs d’origine. L’interface utilise le bleu océan profond.
- La police Savoye sert **uniquement au logo**. Pour l'interface : **Inter** (via `next/font`), lisible et sobre.

### Style général
- Interface **simple, aérée, mobile-first**, coins arrondis (12–16 px), ombres très légères.
- **Gros boutons** (hauteur ≥ 48 px), textes courts, icônes `lucide-react`.
- Bouton principal : fond bleu océan, texte blanc. Bouton secondaire : contour bleu, fond blanc.
- Badges de statut lisibles (texte + couleur douce, jamais la couleur seule).

### Navigation : le dock (obligatoire)
- **Dock flottant en bas de l'écran**, centré, **transparent avec effet flou** (`backdrop-filter: blur`), coins très arrondis, bordure fine claire, marge au-dessus du bord (et de la zone sûre iPhone via `env(safe-area-inset-bottom)`).
- 4 à 5 icônes max, **icône + petit libellé**, l'élément actif en **bleu océan profond**.
- Dock **différent par rôle** :
  - Boutique : Accueil · Nouvelle demande (+) · Commandes · Profil
  - Producteur : Demandes · Commandes · Stock · Commissions · Profil
  - Livreur : Courses · Mes courses · Gains · Profil
  - Relais : Saisir · Comptes · Commandes · Profil
  - Admin : Dashboard · Commandes · Utilisateurs · Paiements
- Prévoir un **padding bas** sur les pages pour que le contenu ne passe pas sous le dock.
- Exemple de base (à adapter) :
```css
.dock {
  position: fixed; left: 50%; transform: translateX(-50%);
  bottom: calc(12px + env(safe-area-inset-bottom));
  background: rgba(255,255,255,.55);
  -webkit-backdrop-filter: blur(18px); backdrop-filter: blur(18px);
  border: 1px solid rgba(255,255,255,.7);
  border-radius: 28px; box-shadow: 0 8px 30px rgba(0,0,0,.10);
}
```

## 10. PWA

- `manifest.json` : nom « CY-BUSINESS », `short_name` « CY-BUSINESS », `display: standalone`, `theme_color: #0F4C75`, `background_color: #FFFFFF`, `lang: fr`.
- Icônes fournies : `icon-192.png`, `icon-512.png` (+ version *maskable*). À placer dans `/public/icons/`.
- Service worker : mise en cache de la coquille de l'app (pages principales, icônes, logo) ; **les données Supabase ne sont pas mises en cache hors-ligne en V1**. Afficher un message clair « Pas de connexion » plutôt qu'une erreur technique.
- Invite d'installation discrète (bouton « Installer l'app »).

## 11. Périmètre

### ✅ V1 (MVP)
Inscription/connexion téléphone + PIN · demande → acceptation → livraison → livré · paiement **manuel (option A)** · commission 3 % avec garde-fou · stock simple du producteur · comptes créés par un relais + PIN temporaire · dashboard admin · PWA · notifications par **lien WhatsApp pré-rempli** (pas d'API payante).

### ⏭️ V2 (ne PAS construire maintenant)
Agrégateur de paiement (FedaPay ou PayDunya) avec reversements automatiques · OTP (idéalement WhatsApp) pour les actions sensibles · points de relais avancés · statistiques/graphiques · notifications push · mode hors-ligne des données · multi-pays.

## 12. Règles pour l'IA (importantes)

1. **Une fonctionnalité à la fois.** Termine, vérifie que ça tourne, puis seulement la suivante. Un **commit GitHub** après chaque étape qui fonctionne.
2. **Respecte le périmètre V1.** Ne code rien de la section V2.
3. **Sécurité d'abord** : RLS sur toutes les tables ; la clé `service_role` n'est utilisée que dans du code serveur ; aucun secret dans le code ni dans Git (`.env.local` dans `.gitignore`).
4. **Montants** : entiers en FCFA ; commission et transitions de statut calculées côté serveur/base.
5. **Jamais de `localStorage` pour des données métier** : tout passe par Supabase.
6. **UI conforme à la section 9** : bleu océan profond/blanc, dock flou, gros boutons, français, logo SVG fourni.
7. **Textes d'interface en français**, simples, sans jargon (« Commission à régler », pas « commission_due »).
8. **Code simple et lisible** : composants courts, noms clairs, pas d'abstraction inutile, pas de dépendance superflue.
9. **Gère toujours** les états de chargement, les erreurs réseau et les listes vides (message + action suggérée).
10. En cas d'ambiguïté sur une règle métier, **pose la question** au lieu d'inventer.

## 13. Ordre de construction conseillé

0. Initialisation Next.js + Tailwind + Supabase client, thème (couleurs, Inter), logo
1. Base de données : tables, types, `settings`, **RLS**, fonctions RPC
2. Authentification téléphone + PIN, inscription, redirection par rôle, PIN temporaire
3. Layout global + **dock** par rôle
4. Espace **boutique** (nouvelle demande, mes commandes)
5. Espace **producteur** (demandes ouvertes, acceptation, stock, commissions)
6. Espace **livreur** (courses, statuts)
7. Espace **relais** (créer comptes, saisir au nom d'une boutique)
8. **Dashboard admin**
9. PWA (manifest, service worker, icônes)
10. Déploiement GitHub → Vercel, variables d'environnement, test avec un compte par rôle

---

*Projet par JOHNSON Philippe — CY-TRADE AFRICA*
