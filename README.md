Foot-EC1Z — Intelligence football (v2)
Application Node.js/Express qui récupère les rencontres via API-Football et affiche une analyse en deux volets : les prédictions du fournisseur et un modèle statistique EC1Z indépendant basé sur les moyennes de buts domicile/extérieur.
Nouveautés de cette version
Interface responsive renommée Foot-EC1Z Intelligence.
Moteur Poisson indépendant : buts attendus, probabilités 1/N/2, over 1.5/2.5/3.5, under 2.5, BTTS et scores les plus probables.
Indicateur de couverture des données. Il mesure la disponibilité des statistiques et ne représente pas une probabilité de réussite.
Comparaison indicative entre la prévision API-Football et le modèle EC1Z.
Si les données nécessaires manquent, le modèle affiche explicitement son indisponibilité au lieu de fabriquer des valeurs par défaut.
Validation des identifiants et des dates, délai maximal des requêtes API, endpoint de santé et messages d'erreur plus clairs.
Clé API conservée côté serveur.
Installation locale
Prérequis : Node.js 20.6 ou plus récent.
```bash
npm install
cp env.example .env
```
Ajoute ta vraie clé dans `.env`, puis :
```bash
npm start
```
Ouvre http://localhost:3000.
Déploiement sur Render
Runtime : Node
Build command : `npm install`
Start command : `npm start`
Environment variables : `API_FOOTBALL_KEY` (obligatoire), `TIMEZONE` (`Europe/Paris`, facultatif).
Le dossier `public/` contient le site statique. La clé API ne doit jamais être ajoutée au HTML.
Endpoints
`GET /api/health` : état du service et présence de la clé (sans révéler la clé).
`GET /api/fixtures?date=AAAA-MM-JJ` : matchs d'une date.
`GET /api/prediction/:fixtureId?league=ID&season=AAAA` : analyse détaillée.
Limites importantes
Le modèle Poisson actuel utilise les moyennes de buts de ligue domicile/extérieur exposées par API-Football. Ce n'est pas encore un modèle entraîné sur un historique complet de matchs, et il ne prend pas encore en compte les compositions confirmées, blessures, météo, calendrier, cotes ou mouvements de marché. Les deux moteurs peuvent donc se tromper.
La couverture des données n'est pas une note de confiance prédictive. Aucune précision de 85 %, 95 % ou 100 % n'est promise. Pour mesurer les performances réelles, il faudra enregistrer chaque prévision avant le coup d'envoi, conserver les probabilités et résultats, puis calculer Brier Score, Log Loss, calibration et ROI sur un échantillon suffisamment grand.
Les buteurs affichés sont des joueurs à surveiller classés par buts par apparition ; ce classement n'est pas une probabilité individuelle de marquer.
Respecte les quotas et conditions d'utilisation de ton fournisseur de données. Les limites API dépendent de ton abonnement.
