import express from "express";

const app = express();
const PORT = Number(process.env.PORT || 3000);
const TZ = process.env.TIMEZONE || "Europe/Paris";
const KEY = process.env.API_FOOTBALL_KEY;
const BASE = "https://v3.football.api-sports.io";
const cache = new Map();

app.disable("x-powered-by");
app.use(express.static("public", { maxAge: "1h", etag: true }));

function cacheKey(endpoint, params) {
  return `${endpoint}?${new URLSearchParams(params)}`;
}

async function api(endpoint, params = {}, ttlSeconds = 300) {
  if (!KEY) throw new Error("Clé API-Football manquante. Configure API_FOOTBALL_KEY dans Render.");
  const key = cacheKey(endpoint, params);
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.data;

  const response = await fetch(`${BASE}/${endpoint}?${new URLSearchParams(params)}`, {
    headers: { "x-apisports-key": KEY },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`API-Football indisponible (${response.status}).`);
  const payload = await response.json();
  const errors = Array.isArray(payload.errors)
    ? payload.errors
    : Object.values(payload.errors || {});
  if (errors.length) throw new Error(errors.join(" "));
  cache.set(key, { data: payload.response || [], expiresAt: Date.now() + ttlSeconds * 1000 });
  return payload.response || [];
}

const finite = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const average = (values) => {
  const valid = values.filter((v) => v !== null);
  return valid.length ? valid.reduce((sum, v) => sum + v, 0) / valid.length : null;
};
const factorial = (n) => {
  let out = 1;
  for (let i = 2; i <= n; i++) out *= i;
  return out;
};
const poisson = (goals, lambda) => (Math.exp(-lambda) * lambda ** goals) / factorial(goals);
const pct = (p) => Math.round(p * 1000) / 10;

// Modèle indépendant : distributions de buts construites à partir des moyennes
// domicile/extérieur fournies par les statistiques de ligue d'API-Football.
function independentModel(teams) {
  const homeStats = teams.home?.league?.goals;
  const awayStats = teams.away?.league?.goals;
  const homeInputs = [finite(homeStats?.for?.average?.home), finite(awayStats?.against?.average?.away)];
  const awayInputs = [finite(awayStats?.for?.average?.away), finite(homeStats?.against?.average?.home)];
  const xgHome = average(homeInputs);
  const xgAway = average(awayInputs);
  const availableInputs = [...homeInputs, ...awayInputs].filter((v) => v !== null).length;

  if (xgHome === null || xgAway === null) {
    return {
      available: false,
      reason: "Statistiques domicile/extérieur insuffisantes pour calculer le modèle indépendant.",
      dataQuality: availableInputs ? "Faible" : "Indisponible",
      dataCoverage: availableInputs * 25,
    };
  }

  let home = 0, draw = 0, away = 0, over15 = 0, over25 = 0, over35 = 0, under25 = 0, btts = 0;
  let best = { probability: -1, score: [0, 0] };
  const matrix = [];
  for (let h = 0; h <= 10; h++) {
    for (let a = 0; a <= 10; a++) {
      const probability = poisson(h, xgHome) * poisson(a, xgAway);
      matrix.push({ home: h, away: a, probability });
      if (h > a) home += probability;
      else if (h === a) draw += probability;
      else away += probability;
      if (h + a > 1) over15 += probability;
      if (h + a > 2) over25 += probability;
      if (h + a > 3) over35 += probability;
      if (h + a <= 2) under25 += probability;
      if (h > 0 && a > 0) btts += probability;
      if (probability > best.probability) best = { probability, score: [h, a] };
    }
  }
  const total = home + draw + away;
  const normalized = (v) => pct(v / total);
  const dataCoverage = availableInputs * 25;
  const quality = dataCoverage === 100 ? "Bonne" : "Partielle";
  return {
    available: true,
    source: "Modèle de Poisson indépendant",
    xgHome: Number(xgHome.toFixed(2)),
    xgAway: Number(xgAway.toFixed(2)),
    topScore: best.score,
    topScoreProb: normalized(best.probability),
    pHome: normalized(home), pDraw: normalized(draw), pAway: normalized(away),
    over15: normalized(over15), over25: normalized(over25), over35: normalized(over35),
    under25: normalized(under25), btts: normalized(btts),
    dataCoverage,
    dataQuality: quality,
    // La confiance décrit la couverture des données, pas la chance de gagner.
    reliability: dataCoverage === 100 ? "Données complètes" : "Données partielles",
    matrix: matrix.sort((a, b) => b.probability - a.probability).slice(0, 5)
      .map((item) => ({ score: `${item.home}-${item.away}`, probability: normalized(item.probability) })),
  };
}

function slimFixture(f) {
  return {
    id: f.fixture.id, date: f.fixture.date, status: f.fixture.status.short,
    elapsed: f.fixture.status.elapsed,
    league: { id: f.league.id, season: f.league.season, name: f.league.name, country: f.league.country, logo: f.league.logo },
    home: { id: f.teams.home.id, name: f.teams.home.name, logo: f.teams.home.logo, goals: f.goals.home },
    away: { id: f.teams.away.id, name: f.teams.away.name, logo: f.teams.away.logo, goals: f.goals.away },
  };
}

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "Foot-EC1Z", apiKeyConfigured: Boolean(KEY), timezone: TZ }));

app.get("/api/fixtures", async (req, res) => {
  const date = String(req.query.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
    return res.status(400).json({ error: "Date invalide (AAAA-MM-JJ)." });
  }
  try {
    const data = await api("fixtures", { date, timezone: TZ }, 300);
    res.set("Cache-Control", "public, max-age=60");
    res.json(data.map(slimFixture));
  } catch (error) {
    res.status(502).json({ error: error.message || "Erreur de récupération des matchs." });
  }
});

app.get("/api/prediction/:id", async (req, res) => {
  const fixtureId = String(req.params.id);
  if (!/^\d+$/.test(fixtureId)) return res.status(400).json({ error: "Identifiant de match invalide." });
  const league = String(req.query.league || "");
  const season = String(req.query.season || "");
  try {
    const [pred] = await api("predictions", { fixture: fixtureId }, 3600);
    if (!pred) return res.status(404).json({ error: "Pas de pronostic disponible pour ce match." });

    let scorers = [];
    let scorersNote = "Classement des buteurs indisponible.";
    if (/^\d+$/.test(league) && /^\d{4}$/.test(season)) {
      try {
        const top = await api("players/topscorers", { league, season }, 86400);
        const teamIds = [pred.teams.home.id, pred.teams.away.id];
        scorers = top.filter((p) => teamIds.includes(p.statistics?.[0]?.team?.id))
          .map((p) => {
            const stats = p.statistics[0];
            const goals = Number(stats.goals?.total || 0);
            const appearances = Math.max(1, Number(stats.games?.appearences || 1));
            return { name: p.player.name, photo: p.player.photo, teamId: stats.team.id, goals, apps: appearances,
              rate: Number((goals / appearances).toFixed(2)) };
          }).sort((a, b) => b.rate - a.rate).slice(0, 8);
        scorersNote = scorers.length ? "Classement indicatif basé sur les buts par apparition, pas une probabilité individuelle." : "Aucun buteur classé trouvé pour ces équipes.";
      } catch {
        scorersNote = "Buteurs indisponibles pour cette compétition ou cette saison.";
      }
    }

    const model = independentModel(pred.teams || {});
    res.json({
      predictions: pred.predictions,
      teams: {
        home: { id: pred.teams.home.id, name: pred.teams.home.name, logo: pred.teams.home.logo, last5: pred.teams.home.last_5 },
        away: { id: pred.teams.away.id, name: pred.teams.away.name, logo: pred.teams.away.logo, last5: pred.teams.away.last_5 },
      },
      comparison: pred.comparison,
      model,
      scorers, scorersNote,
      analysis: {
        providerPredictionAvailable: Boolean(pred.predictions?.percent),
        independentModelAvailable: model.available,
        agreement: model.available && pred.predictions?.percent
          ? (Math.abs(Number(pred.predictions.percent.home) - model.pHome) <= 12 ? "Proches" : "Désaccord à examiner")
          : "Comparaison indisponible",
      },
    });
  } catch (error) {
    res.status(502).json({ error: error.message || "Erreur pendant l'analyse du match." });
  }
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Erreur interne du serveur." });
});

app.listen(PORT, () => console.log(`Foot-EC1Z prêt sur le port ${PORT} (${TZ})`));
