# Pronostics foot – tous les matchs du monde

Application web qui récupère **automatiquement** les matchs du monde entier (jour, demain, après-demain, ou n'importe quelle date) et affiche pour chacun un pronostic : probabilités de victoire/nul, score probable, buts attendus, plus de 2,5 buts, comparaison des équipes et buteurs probables.

Aucune saisie ni mise à jour manuelle : les données viennent de l'API [API-Football](https://www.api-football.com/).

## Installation (5 minutes)

1. Crée un compte gratuit sur https://dashboard.api-football.com et copie ta clé API.
2. Installe [Node.js](https://nodejs.org) version 20.6 ou plus récente.
3. Dans ce dossier :
   ```bash
   npm install
   cp .env.example .env     # puis colle ta clé dans .env
   npm start
   ```
4. Ouvre http://localhost:3000

## Mettre le site en ligne

Héberge-le sur Render, Railway, Fly.io ou n'importe quel serveur Node :
- commande de build : `npm install`
- commande de démarrage : `node server.js`
- variables d'environnement : `API_FOOTBALL_KEY` (obligatoire), `TIMEZONE` (facultatif)

La clé reste côté serveur, elle n'est jamais visible dans le navigateur.

## Quota de l'API

Le plan gratuit permet 100 requêtes par jour. L'application les économise avec un cache :
- la liste des matchs d'un jour = 1 requête (cache 5 min)
- le pronostic d'un match = 1 requête, ouverte seulement au clic (cache 1 h)
- les meilleurs buteurs d'un championnat = 1 requête (cache 24 h)

Pour un usage intensif ou public, passe à un plan payant.

## Comment sont calculés les pronostics

- Probabilités 1/N/2 et conseil : fournis par l'API (forme, attaque, défense, historique des confrontations).
- Score probable, buts attendus, +2,5 buts, les deux marquent : modèle de Poisson calculé à partir des moyennes de buts marqués et encaissés (domicile/extérieur).
- Probabilité de marquer d'un joueur : estimation simple à partir de ses buts par match dans le classement des buteurs.

Ce sont des estimations statistiques, pas des certitudes. Si tu les utilises pour parier, ne mise jamais plus que ce que tu peux te permettre de perdre.
