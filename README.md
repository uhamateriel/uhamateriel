# UHAmateriel

> **Projet expérimental et non officiel**, réalisé par un étudiant de GEII. Ce n’est pas un site ni un service officiel de l’Université de Haute-Alsace. Les données peuvent être inexactes ou perdues et la disponibilité n’est pas garantie.

Application web de gestion et de suivi du matériel pédagogique, avec une attention particulière aux besoins du GEII.

Site public : <https://uhamateriel.github.io/uhamateriel/>

## Architecture du code

- `index.html` : titre, description, URL canonique et données structurées lues par les moteurs de recherche.
- `src/main.tsx` : point d’entrée React; monte l’application dans la page.
- `src/App.tsx` : interface et logique métier. Gère le matériel, les emprunts, les comptes, les rôles, les signalements, la connexion et les appels Supabase. En mode démo, les données sont conservées dans `localStorage` sous des clés `uha-*`.
- `src/App.css` et `src/index.css` : styles de l’application et styles globaux.
- `src/lib/supabase.ts` : crée le client Supabase à partir des variables `VITE_SUPABASE_*`. Sans ces variables, l’application passe en mode démo local.
- `supabase/schema.sql` : tables, fonctions SQL, déclencheurs et règles Row Level Security (RLS). C’est la référence des rôles et des permissions côté base de données.
- `supabase/functions/delete-user/index.ts` : Edge Function pour supprimer un compte Auth. Elle valide la session, relit le rôle depuis `profiles`, protège le compte admin principal et utilise la clé de service uniquement côté serveur.
- `.env.example` : noms et format des variables locales, sans valeurs secrètes.
- `.github/workflows/deploy.yml` : construit l’application et publie `dist/` sur GitHub Pages à chaque push sur `main`.
- `vite.config.ts` : configuration Vite; GitHub Actions définit le préfixe de chemin correspondant au dépôt Pages.

### Flux principaux

1. Au démarrage, `src/lib/supabase.ts` choisit Supabase ou la démo locale.
2. En mode Supabase, `src/App.tsx` récupère la session et charge les données des tables. Les permissions ne reposent pas uniquement sur les boutons de l’interface : les politiques RLS du schéma les appliquent aussi côté serveur.
3. La création d’un compte Auth déclenche la création d’un profil avec le rôle `pending`. Un administrateur ou un professeur peut ensuite vérifier/attribuer certains rôles selon les règles RLS.
4. La suppression d’un compte passe par l’Edge Function `delete-user`; supprimer seulement une ligne de `profiles` ne supprime pas le compte Auth.

## Travailler en local

Prérequis : Node.js 22 ou une version compatible avec Vite 8, npm, Git et (pour le mode réel) un projet Supabase.

```bash
git clone https://github.com/uhamateriel/uhamateriel.git
cd uhamateriel
npm install
cp .env.example .env.local
npm run dev
```

Ouvrir l’URL locale affichée par Vite. `.env.local` est ignoré par Git grâce à la règle `*.local`; `.env.example` est volontairement suivi par Git et ne doit contenir que des valeurs fictives.

Pour lancer la démo locale, laisser les valeurs Supabase vides dans `.env.local`. Pour connecter Supabase, remplacer les exemples par l’URL du projet et la clé publique `anon`/publishable. **Ne jamais mettre `service_role` ou une clé `sb_secret_*` dans le navigateur, `.env.local`, le dépôt, ni dans les secrets de build GitHub Pages.** Une variable `VITE_*` est intégrée au JavaScript public.

## Initialiser Supabase

1. Créer un projet Supabase.
2. Ouvrir **SQL Editor**, coller et exécuter `supabase/schema.sql`.
3. Vérifier/créer le bucket Storage `item-photos` (les photos sont stockées séparément des tables SQL).
4. Dans **Authentication**, configurer le fournisseur Email selon le besoin du projet. Pour le parcours documenté ici, l’authentification anonyme est également activée pour les actions invitées.
5. Copier `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` depuis les paramètres API du projet dans `.env.local`.
6. Dans **Authentication → URL Configuration**, ajouter l’URL locale et `https://uhamateriel.github.io/uhamateriel/` aux URL autorisées.

### Créer ou rétablir un administrateur

Créer d’abord son compte depuis l’application, puis exécuter dans le SQL Editor en remplaçant l’adresse :

```sql
update public.profiles
set role = 'admin', verified = true, protected_admin = true
where lower(email) = lower('admin@exemple.fr');

select id, email, role, verified, protected_admin
from public.profiles
where lower(email) = lower('admin@exemple.fr');
```

Le résultat doit afficher `role = admin`. `protected_admin = true` protège ce compte contre la suppression depuis l’application. Garder au moins un administrateur actif.

Dans l’application, le premier administrateur ne peut pas modifier son propre rôle ni retirer sa protection. Les autres administrateurs ne peuvent pas modifier le rôle d’un administrateur ni promouvoir un compte au rôle admin; seul le premier administrateur peut gérer les rôles des autres administrateurs. Ces règles sont appliquées par un déclencheur SQL, en plus des contrôles de l’interface. Les opérations du propriétaire du projet depuis le SQL Editor Supabase restent des opérations privilégiées.

Après une mise à jour de `supabase/schema.sql`, exécuter de nouveau le fichier dans le SQL Editor pour installer le déclencheur et les politiques à jour.

### Déployer la suppression de compte

La clé de service est fournie à l’Edge Function par l’environnement serveur Supabase; elle ne doit pas être copiée dans le frontend.

```bash
npx supabase login
npx supabase link --project-ref VOTRE_PROJECT_REF
npx supabase functions deploy delete-user
```

Après une modification de cette fonction, il faut la redéployer. Si la suppression répond que le profil n’est pas admin, vérifier le résultat SQL ci-dessus, que l’utilisateur connecté est bien ce profil, puis redéployer la fonction. Une erreur de lecture du profil est maintenant distinguée d’un vrai refus de rôle.

## Opérations de maintenance SQL

Les requêtes suivantes sont **irréversibles**. Exporter une sauvegarde avant exécution et vérifier le projet Supabase sélectionné.

Pour vider les données fonctionnelles tout en gardant les comptes et leurs profils :

```sql
begin;
delete from public.inventory_items;
delete from public.bug_reports;
delete from public.app_settings;
delete from public.rooms;
delete from public.equipment_names;
delete from public.allowed_emails;
delete from public.blocked_emails;
commit;
```

Pour repartir de zéro, supprimer également **tous les comptes Auth** (cela supprime leurs profils en cascade). À exécuter séparément et seulement si c’est bien voulu :

```sql
delete from auth.users;
```

Les fichiers du bucket Storage ne sont pas supprimés par ces requêtes. Les gérer dans **Storage → item-photos**. Ne pas supprimer directement les lignes internes de `storage.objects` avec SQL : utiliser l’interface Storage ou l’API Storage afin que les fichiers soient réellement retirés.

## Publication et visibilité Google

Le workflow GitHub Pages utilise les secrets de dépôt `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` pour construire le site. Sans ces deux secrets, le déploiement est en mode démo. Dans **Settings → Pages**, choisir **GitHub Actions** comme source.

Le titre, la description, l’URL canonique, les données structurées, `public/robots.txt` et `public/sitemap.xml` donnent aux moteurs les informations publiques cohérentes sur le site. Cette adresse GitHub Pages est servie sous `/uhamateriel/`; les robots standards cherchent habituellement `robots.txt` à la racine du domaine, qui n’est pas nécessairement contrôlée par ce dépôt. Déclarer directement le sitemap dans Google Search Console est donc important. Google décide seul des résultats et de la correction des fautes : aucun fichier ne peut garantir que le site sera proposé pour chaque variante mal orthographiée. Vérifier également la propriété du site dans Search Console. La variante officielle à diffuser est `UHAmateriel` et l’adresse `https://uhamateriel.github.io/uhamateriel/`.

## Git et espace de travail VS Code

Pour cloner le dépôt dans un répertoire de travail :

```bash
mkdir -p ~/workspace
cd ~/workspace
git clone https://github.com/uhamateriel/uhamateriel.git
cd uhamateriel
code .
```

Après avoir modifié le code, vérifier puis publier :

```bash
git status
npm run build
npm run lint
git add README.md index.html package.json package-lock.json public src supabase
git commit -m "Décrire brièvement la modification"
git push origin main
```

GitHub Actions publiera le site après le push. Ne jamais ajouter `.env.local` ni une clé privée avec `git add`.

## Vérification

```bash
npm run build
npm run lint
```
