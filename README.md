# FOOT PULSE — version Cloudflare Workers

Application de matchs et d'analyses football, adaptée à **Cloudflare Workers + Assets**. Elle utilise API-Football côté serveur : la clé n'est jamais envoyée au navigateur.

## Déploiement simple depuis un iPhone ou un PC

1. Décompressez cette archive.
2. Envoyez le contenu du dossier `foot-predictions-cloudflare` dans un dépôt GitHub.
3. Dans Cloudflare, ouvrez **Workers & Pages** → **Create** → **Import a repository** et choisissez ce dépôt.
4. Si Cloudflare demande une commande de déploiement, utilisez `npm run deploy`. Le fichier `wrangler.json` définit déjà le Worker et le dossier statique `public`.
5. Dans les paramètres du Worker, ouvrez **Settings → Variables and Secrets** et ajoutez une variable secrète :
   - Nom : `API_FOOTBALL_KEY`
   - Valeur : votre clé API-Football
6. Redéployez le Worker. Ouvrez l'adresse `*.workers.dev` fournie par Cloudflare.

## Déploiement depuis un terminal (optionnel)

Prérequis : Node.js 20+.

```bash
npm install
npx wrangler login
npx wrangler secret put API_FOOTBALL_KEY
npm run deploy
```

Pour tester localement : `npm run dev`, puis ouvrez l'adresse indiquée par Wrangler. Pour que les appels API fonctionnent en local, renseignez le secret via `npx wrangler secret put API_FOOTBALL_KEY` ou utilisez un fichier `.dev.vars` local (ne jamais le committer).

## Fonctionnalités

- Calendrier par date, matchs mondiaux disponibles dans l'API.
- Recherche par équipe, compétition ou pays.
- Détails au clic : probabilités 1/N/2 fournies par API-Football, comparaison, score modal, buts attendus, +2,5 buts, les deux équipes marquent.
- Buteurs du championnat lorsqu'ils sont accessibles avec l'abonnement API.
- Cache Cloudflare pour limiter les appels répétés.
- Interface responsive, adaptée au mobile.

## Important

- Les données et compétitions dépendent de la couverture API-Football et de votre quota/abonnement. « Tous les matchs du monde » signifie tous les matchs retournés par le fournisseur, pas une garantie d'exhaustivité absolue.
- Les scores et probabilités sont des estimations. Aucun pronostic n'est fiable à 100 % et les buteurs peuvent être indisponibles selon la compétition ou l'accès API.
- La clé API qui a été collée dans l'ancienne conversation doit être **révoquée puis remplacée** dans le tableau de bord API-Football. Ne la mettez jamais dans le code, GitHub ou un message.
- Le cache d'API-Football est appliqué côté Cloudflare. Le quota et les limites du fournisseur continuent de s'appliquer.
