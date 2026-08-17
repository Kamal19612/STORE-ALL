# Déploiement — store.socialracine.com (option 1 : Vite dev)

Guide de référence pour **https://store.socialracine.com** sur ce serveur.

Ce projet utilise l’**option 1** : Apache fait un reverse-proxy vers **Vite en mode développement** (port **5176**). Le dossier `frontend/dist/` n’est **pas** servi directement par Apache. Après un `npm run build`, il faut donc **ne pas** copier `dist/` vers un DocumentRoot — il suffit que Vite tourne et que les fichiers utiles soient dans `frontend/public/`.

---

## Architecture

```
Navigateur (HTTPS)
    │
    ▼
Apache — /etc/apache2/sites-available/tirips-le-ssl.conf
    │   ServerName: store.socialracine.com
    │   ProxyPass / → http://127.0.0.1:5176/
    │
    ▼
Vite dev (npm run dev) — port 5176
    ├── Code source React (src/) — pages, routes, composants
    ├── Dossier public/ — fichiers statiques à la racine du site
    │   └── public/downloads/*.apk  →  /downloads/*.apk
    └── Proxy interne :
            /api      →  http://127.0.0.1:8085/api
            /uploads  →  http://127.0.0.1:8085/uploads

Spring Boot (STORE-ALL) — port 8085
    └── API boutique, commandes, livraison, etc.
```

### URLs importantes

| URL | Rôle |
|-----|------|
| https://store.socialracine.com | Boutique vitrine (React) |
| https://store.socialracine.com/livreur | Page d’installation app livreur |
| https://store.socialracine.com/downloads/SPIRIT-LIVRAISON-arm64-v8a.apk | APK Android (téléphones récents) |
| https://spdelivery.socialracine.com | API backend (utilisée par l’APK livreur) |

### Fichiers de configuration

| Fichier | Contenu |
|---------|---------|
| `/etc/apache2/sites-available/tirips-le-ssl.conf` | Apache → proxy Vite :5176 |
| `STORE-ALL/frontend/.env` | Ports, `VITE_STORE_CODE`, HMR public |
| `STORE-ALL/frontend/apache-store-socialracine.conf` | Modèle Apache (copie dans sites-available) |
| `SPIRIT-LIVRAISON/scripts/build_apk.sh` | Build APK + copie vers `public/downloads/` |

---

## Démarrage initial (ou après reboot serveur)

```bash
cd /var/www/html/Sucre_Store/STORE-ALL

# Premier démarrage (Supabase + .env + npm run dev)
./scripts/store-all-dev-bg.sh

# Démarrages suivants (sans relancer tout le setup)
./scripts/store-all-dev-bg.sh --no-setup
```

Vérifier :

```bash
./scripts/store-all-dev-bg.sh status
curl -sI http://127.0.0.1:5176/livreur | head -3
curl -sI https://store.socialracine.com/livreur | head -3
```

Le statut doit afficher `RUNNING` et les deux `curl` doivent répondre `HTTP/1.1 200`.

---

## Mise à jour du site web (pages, styles, routes)

Les modifications dans `STORE-ALL/frontend/src/` sont prises en compte **automatiquement** par Vite (hot reload) tant que le processus dev tourne.

**Commandes :**

```bash
cd /var/www/html/Sucre_Store/STORE-ALL

# Si la page ne se met pas à jour ou après un crash
./scripts/store-all-dev-bg.sh down
./scripts/store-all-dev-bg.sh --no-setup

# Suivre les logs en cas de problème
./scripts/store-all-dev-bg.sh logs
```

**Pas nécessaire** pour l’option 1 :

- `npm run build` (sauf si vous voulez vérifier que le build passe)
- Copier `dist/` quelque part
- `systemctl reload apache2` (la config Apache ne change pas)

---

## Mise à jour de l’APK livreur + page /livreur

### 1. Builder l’APK

```bash
cd /var/www/html/Sucre_Store/SPIRIT-LIVRAISON
./scripts/build_apk.sh
```

Durée typique : **3 à 15 minutes** (Gradle). Ne pas interrompre (Ctrl+C).

Le script :

- compile 3 APK (arm64-v8a, armeabi-v7a, x86_64) dans `SPIRIT-LIVRAISON/releases/`
- copie l’arm64 vers `STORE-ALL/frontend/public/downloads/` :
  - `SPIRIT-LIVRAISON-arm64-v8a.apk`
  - `SPIRIT-LIVRAISON-latest-arm64-v8a.apk`
- intègre le serveur par défaut : `https://spdelivery.socialracine.com` (boutique `spirit`)

### 2. Vérifier les fichiers

```bash
ls -lh /var/www/html/Sucre_Store/STORE-ALL/frontend/public/downloads/
ls -lh /var/www/html/Sucre_Store/SPIRIT-LIVRAISON/releases/SPIRIT-LIVRAISON-v*-arm64-v8a.apk
```

### 3. Vérifier le téléchargement public

```bash
curl -sI https://store.socialracine.com/downloads/SPIRIT-LIVRAISON-arm64-v8a.apk | head -5
```

Attendu : `HTTP/1.1 200` et un `Content-Length` d’environ **34 Mo**.

### 4. Tester la page

Ouvrir sur téléphone ou navigateur :

**https://store.socialracine.com/livreur**

- bouton « Télécharger l’application Android »
- installation APK (autoriser sources inconnues si demandé)
- connexion avec identifiants livreur STORE-ALL

---

## Surcharges optionnelles (build APK)

```bash
cd /var/www/html/Sucre_Store/SPIRIT-LIVRAISON

DEFAULT_BACKEND_ORIGIN=https://spdelivery.socialracine.com \
DEFAULT_STORE_CODE=spirit \
./scripts/build_apk.sh
```

---

## Commandes utiles au quotidien

```bash
# État du front Vite
cd /var/www/html/Sucre_Store/STORE-ALL
./scripts/store-all-dev-bg.sh status

# Arrêter Vite (+ libère les ports 5176 et 8085 selon le script)
./scripts/store-all-dev-bg.sh down

# Redémarrer Vite
./scripts/store-all-dev-bg.sh --no-setup

# Logs Vite / npm run dev
./scripts/store-all-dev-bg.sh logs
# (Ctrl+C pour quitter tail)

# Processus sur le port 5176
ss -tlnp | grep 5176

# Test local rapide
curl -sI http://127.0.0.1:5176/
curl -sI http://127.0.0.1:5176/livreur
curl -sI http://127.0.0.1:5176/downloads/SPIRIT-LIVRAISON-arm64-v8a.apk

# Test public HTTPS
curl -sI https://store.socialracine.com/livreur
curl -sI https://store.socialracine.com/downloads/SPIRIT-LIVRAISON-arm64-v8a.apk

# Logs Apache
sudo tail -f /var/log/apache2/store.socialracine.com-error.log
sudo tail -f /var/log/apache2/store.socialracine.com-access.log
```

---

## Dépannage

### Le site ne répond plus (502 / page blanche)

1. Vérifier que Vite tourne : `./scripts/store-all-dev-bg.sh status`
2. Si `STOPPED` : `./scripts/store-all-dev-bg.sh --no-setup`
3. Consulter les logs : `./scripts/store-all-dev-bg.sh logs`

### `/livreur` OK mais le téléchargement APK en 404

1. Vérifier que le fichier existe :
   ```bash
   ls -lh STORE-ALL/frontend/public/downloads/SPIRIT-LIVRAISON-arm64-v8a.apk
   ```
2. Si absent : relancer `./scripts/build_apk.sh` dans `SPIRIT-LIVRAISON`
3. Tester en local : `curl -sI http://127.0.0.1:5176/downloads/SPIRIT-LIVRAISON-arm64-v8a.apk`

### Message Gradle « Already watching path »

Avertissement Flutter fréquent ; **sans impact** si les lignes `✓ Built ...apk` apparaissent à la fin.

### Build APK interrompu

Si Gradle a été coupé (Ctrl+C), les APK dans `releases/` peuvent être absents ou datés d’une ancienne session. Relancer `./scripts/build_apk.sh` jusqu’au message final avec `ls -lh` des fichiers.

### L’app livreur ne se connecte pas après installation

- Vérifier que le backend répond : `curl -sI https://spdelivery.socialracine.com/api/health` (ou endpoint équivalent)
- Utiliser un **compte livreur** STORE-ALL, pas un compte client boutique
- Réinstaller l’APK buildée récemment (celle avec `--dart-define` serveur intégré)

### Apache / SSL

La config SSL est gérée par Let’s Encrypt (`/etc/letsencrypt/live/store.socialracine.com/`). En cas de changement de vhost :

```bash
sudo apache2ctl configtest
sudo systemctl reload apache2
```

---

## Ce que `npm run build` fait (et ne fait pas) en option 1

`npm run build` produit `frontend/dist/` (HTML, JS, CSS minifiés + copie de `public/` dont `downloads/`).

En **option 1**, Apache **n’utilise pas** `dist/`. Le build reste utile pour :

- vérifier qu’il n’y a pas d’erreur de compilation avant mise en prod
- préparer une future bascule vers l’option 2 (fichiers statiques)

Pour le fonctionnement actuel du site public, **seul Vite dev + `public/downloads/` comptent**.

---

## Option 2 (non utilisée ici)

Servir `frontend/dist/` directement via Apache (DocumentRoot) avec proxy `/api` et `/uploads` vers le port 8085. Plus stable en production long terme, mais nécessite de modifier `tirips-le-ssl.conf` et d’arrêter Vite dev. Non documentée en détail dans ce fichier — l’équipe a choisi l’option 1.

---

## Checklist rapide — nouvelle version livreur

- [ ] `./scripts/build_apk.sh` terminé sans erreur
- [ ] `public/downloads/SPIRIT-LIVRAISON-arm64-v8a.apk` présent (~34 Mo)
- [ ] `./scripts/store-all-dev-bg.sh status` → RUNNING
- [ ] https://store.socialracine.com/livreur accessible
- [ ] Téléchargement APK OK depuis le téléphone
- [ ] Connexion livreur testée sur un appareil neuf

---

*Dernière mise à jour : juin 2026 — serveur vmi3093663, dépôt `/var/www/html/Sucre_Store`.*
