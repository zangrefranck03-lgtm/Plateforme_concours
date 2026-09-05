# Succès Concours

Plateforme de préparation aux concours (BEPC, BAC, Licence) — Burkina Faso.

Ce dépôt contient les deux projets qui composent la plateforme :

```
succes-concours/
├── backend/     → API Node.js/Express + PostgreSQL
└── frontend/    → Application React (candidat + back-office admin)
```

Les deux tournent **en local, séparément, en même temps** pendant le développement — ce ne sont pas des sous-modules l'un de l'autre.

---

## 🚀 Installation complète (à faire une fois, sur chaque poste)

### 1. Outils à installer

| Outil | Où le télécharger | Pourquoi |
|---|---|---|
| **Node.js** (LTS) | [nodejs.org](https://nodejs.org) | Fait tourner le backend et le frontend |
| **PostgreSQL** (16 ou 17) | [postgresql.org/download](https://www.postgresql.org/download/) | Base de données. Coche l'installation de **pgAdmin 4** (interface graphique incluse) |
| **Git** | [git-scm.com](https://git-scm.com/downloads) | Pour cloner ce dépôt et contribuer |
| **VS Code** | [code.visualstudio.com](https://code.visualstudio.com) | Éditeur recommandé |

Vérifie les installations dans un terminal :
```
node -v
git --version
```

### 2. Cloner le dépôt

```
git clone <URL_DU_DEPOT_GITHUB>
cd succes-concours
```
(L'URL exacte sera celle affichée sur la page GitHub du dépôt, bouton vert "Code".)

Ouvre le dossier `succes-concours` dans VS Code (File → Open Folder).

### 3. Créer la base de données

Dans pgAdmin : clic droit sur *Databases* → *Create* → *Database*, nomme-la `concours_dev`.

Query Tool sur cette base → ouvre `backend/schema.sql` → exécute (F5). Ce fichier unique crée tout : tables, triggers, gamification (XP/séries), badges, objectif concours.

### 4. Configurer et lancer le backend

Dans un terminal VS Code :
```
cd backend
npm install
```

Copie `.env.example` en `.env`, puis remplis :
```
DATABASE_URL=postgresql://postgres:TON_MOT_DE_PASSE@localhost:5432/concours_dev
PORT=3000
JWT_SECRET=...
JWT_EXPIRATION=30d
```

Génère un vrai `JWT_SECRET` :
```
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Crée ton compte admin (aucune route publique ne permet d'en créer un — sécurité volontaire) :
```
node scripts/creer-admin.js "Ton Nom" toi@exemple.com tonmotdepasse123
```

Lance le serveur :
```
npm run dev
```
→ doit afficher `Serveur démarré sur http://localhost:3000`. **Laisse ce terminal ouvert.**

### 5. Configurer et lancer le frontend

Nouveau terminal (icône `+`, sans fermer celui du backend) :
```
cd frontend
npm install
```

Copie `.env.example` en `.env` (la valeur par défaut `VITE_API_URL=http://localhost:3000/api` convient si le backend tourne sur le port 3000).

Lance :
```
npm run dev
```
→ ouvre l'adresse affichée (en général http://localhost:5173/).

### 6. Vérifier que tout fonctionne

- http://localhost:3000/api/health → `{"statut":"ok","base_de_donnees":"connectee"}`
- http://localhost:5173/ → écran de connexion (fond bleu nuit)

Connecte-toi avec ton compte admin, ou crée un compte candidat via "Inscris-toi".

---

## 👥 Travailler à plusieurs sur ce dépôt

### Ajouter des collaborateurs (à faire une fois, sur GitHub.com)

Sur la page du dépôt : **Settings → Collaborators and teams → Add people** → entre le nom d'utilisateur GitHub ou l'email de chaque camarade. Ils recevront une invitation à accepter par email.

Chaque collaborateur doit ensuite suivre la section *Installation complète* ci-dessus sur **son propre poste** — chacun a sa propre base PostgreSQL locale et son propre fichier `.env` (jamais partagé, jamais commité).

### Workflow recommandé (simple, adapté à une équipe de 3)

Pour l'instant, avec une petite équipe qui démarre, travailler directement sur `main` avec des commits fréquents est suffisant. Le jour où ça devient gênant (deux personnes qui touchent la même chose en même temps), on passera à une branche par fonctionnalité :

```
git checkout -b nom-de-la-fonctionnalite
# ... modifications ...
git add .
git commit -m "Description claire du changement"
git push origin nom-de-la-fonctionnalite
```
puis ouvrir une *Pull Request* sur GitHub pour que quelqu'un d'autre relise avant de fusionner dans `main`.

### Règle d'or

**Ne jamais commiter un fichier `.env` réel** (mots de passe, `JWT_SECRET`). Le `.gitignore` de ce dépôt l'empêche déjà par défaut, mais reste vigilant si tu ajoutes de nouveaux fichiers de config.

---

## 📚 Pour aller plus loin

- `backend/README.md` — détail de toutes les routes de l'API
- `frontend/README.md` — structure des écrans, identité visuelle
- `backend/migrations/` — historique des évolutions de la base (à exécuter uniquement sur une base **déjà existante** créée avant ces ajouts ; une base neuve via `schema.sql` les contient déjà toutes)

## 🚀 Déploiement

- **Frontend (PWA)** : Vercel — config prête dans `frontend/vercel.json` (réécriture SPA). Définir `VITE_API_URL` vers l'URL de l'API.
- **Backend** : Render ou Railway — `backend/render.yaml` (Render) et `backend/Procfile` (Heroku/Railway) sont prêts. Renseigner `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`, `PAYMENT_WEBHOOK_SECRET`.
- **Android** : `cd frontend && npx cap add android && npx cap sync && npx cap open android`, puis build/APK. iOS : même base de code via Capacitor, à activer sur macOS/Xcode (phase ultérieure).

## 🚧 En attente d'identifiants externes (interfaces prêtes)

- Appels IA réels (classification/génération) — `IA_PROVIDER` + clé Anthropic
- OCR des documents scannés — `OCR_PROVIDER` (tesseract ou google)
- Passerelles Mobile Money (Orange/Moov/Telecel/Coris) — variables `*_API_KEY` / `*_API_SECRET`
- Réinitialisation de mot de passe
