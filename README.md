# Service Desk Planner

Prototype fonctionnel v0.1.0 d'une application web de gestion des permanences du Service Desk.

## Décisions fonctionnelles retenues

- Mode self-service : chaque technicien gère ses propres affectations.
- Couverture contrôlée par rôle (AMG / HELPDESK).
- Hébergement cible : GitHub Pages + Supabase.
- Accès prévu pour tous les techniciens.
- Import initial depuis `Calendar_2027.xlsm`.

## Contenu livré

- Interface React responsive : planning hebdomadaire, équipe, statistiques.
- Mode démonstration local : les modifications sont conservées dans le navigateur.
- Connexion Supabase Auth lorsque les variables d'environnement sont configurées.
- Schéma PostgreSQL avec Row Level Security, profils, affectations, jours fériés, règles de couverture et audit.
- Import des 19 techniciens, des 522 choix présents en 2027 et des 12 dates reprises de la plage nommée `Holidays` du classeur.
- Les codes AM, PM et ALL sont les seuls comptabilisés comme permanences dans le récapitulatif.

## Démarrer en local

Prérequis : Node.js 20 ou supérieur.

```bash
npm install
npm run dev
```

Ouvrir l'URL affichée par Vite (habituellement http://localhost:5173).

Sans variables Supabase, l'application démarre en mode démonstration. Les données sont stockées dans le `localStorage` du navigateur. Ce mode n'est pas collaboratif.

## Configurer Supabase

1. Créer un projet Supabase.
2. Dans SQL Editor, exécuter `supabase/schema.sql`.
3. Copier `.env.example` vers `.env`.
4. Renseigner `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`.
5. Pour importer les données, renseigner également `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` dans l'environnement du terminal (la clé service-role ne doit jamais être exposée dans le frontend).
6. Exécuter `npm run import:supabase`.
7. Créer les comptes des techniciens dans Supabase Auth (ou leur envoyer des invitations).
8. Associer chaque compte à son technicien dans `public.profiles`.

Exemple d'association :

```sql
update public.profiles p
set technician_id = t.id
from public.technicians t
where p.user_id = 'UUID_AUTH_USER'
  and t.name = 'Nom Prénom';
```

Pour donner les droits d'administration à un compte responsable :

```sql
update public.profiles
set app_role = 'admin'
where user_id = 'UUID_AUTH_USER';
```

Le responsable doit être créé dans Supabase Auth avant cette opération. Le profil est créé automatiquement par le trigger.

## Déployer sur GitHub Pages

1. Créer un dépôt GitHub et y pousser le contenu de ce dossier.
2. Ajouter `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` dans les secrets/actions variables du dépôt si le mode cloud est activé.
3. Dans les paramètres du dépôt, activer GitHub Pages avec GitHub Actions.
4. Ajouter le workflow de déploiement adapté au dépôt (ou configurer le build `npm ci && npm run build`, répertoire `dist`).

`vite.config.js` utilise `base: './'`, ce qui permet un déploiement dans un sous-répertoire GitHub Pages.

## Règles de couverture connues

Le classeur actuel contient les minima globaux 2 AM et 1 PM. Toutefois, les formules de la feuille `Calculation` ne comptabilisent que les techniciens dont le rôle est `HELPDESK`. En conséquence :

- HELPDESK : import des minima historiques 2 AM / 1 PM.
- AMG : minima laissés à `NULL` / à configurer.
- Les affectations ALL couvrent les deux demi-journées dans le calcul.
- Les jours fériés importés sont conservés comme données de calendrier.

Ne pas considérer les règles AMG comme validées tant que les minima métier n'ont pas été confirmés.

## Limites de cette première version

- L'interface de démonstration permet de sélectionner un profil pour simuler l'expérience individuelle.
- En mode Supabase, la base impose qu'un utilisateur ne modifie que les affectations du technicien lié à son profil (ou soit administrateur).
- L'écran d'administration des comptes, des minima AMG et des règles détaillées reste à développer.
- La synchronisation cloud de l'écran d'équipe et du planning est en place comme première intégration ; l'application doit encore être testée avec un projet Supabase réel avant mise en production.
- Aucun compte utilisateur ni mot de passe n'est inclus dans l'import Excel.

## Historique

- **0.1.0** — Socle initial : interface planning/équipe/statistiques, import 2027, schéma Supabase et règles RLS.
