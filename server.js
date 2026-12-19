import express from "express";

const KEY = process.env.API_FOOTBALL_KEY;
const PORT = process.env.PORT || 3000;
const TZ = process.env.TIMEZONE || "Europe/Paris";
const BASE = "https://v3.football.api-sports.io";

if (!KEY) {
  console.error("Clé manquante : copie .env.example en .env et renseigne API_FOOTBALL_KEY.");
  process.exit(1);
}

// ---------- Appel API avec cache mémoire (économise le quota) ----------
const cache = new Map();

async function api(endpoint, params, ttlSeconds) {
  const qs = new URLSearchParams(params).toString();
  const key = `${endpoint}?${qs}`;
  const hit = cache.get(key);
  if (hit && hit.exp > Date.now()) return hit.data;

  const r = await fetch(`${BASE}/${endpoint}?${qs}`, { headers: { "x-apisports-key": KEY } });
  if (!r.ok) throw new Error(`API-Football a répondu ${r.status}`);
  const j = await r.json();
  const errs = Array.isArray(j.errors) ? j.errors : Object.values(j.errors || {});
  if (errs.length) throw new Error(errs.join(" "));

  cache.set(key, { data: j.response, exp: Date.now() + ttlSeconds * 1000 });
  return j.response;
}

// ---------- Modèle de Poisson : buts attendus et score le plus probable ----------
const fact = (n) => (n <= 1 ? 1 : n * fact(n - 1));
const pois = (k, l) => (Math.exp(-l) * Math.pow(l, k)) / fact(k);
const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
};
const mean = (...vals) => {
  const ok = vals.filter((v) => v !== null);
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : 1.3;
};

function poissonModel(teams) {
  const h = teams.home.league?.goals;
  const a = teams.away.league?.goals;
  const xgHome = mean(num(h?.for?.average?.home), num(a?.against?.average?.away));
  const xgAway = mean(num(a?.for?.average?.away), num(h?.against?.average?.home));

  let pHome = 0, pDraw = 0, pAway = 0, over25 = 0, btts = 0;
  let best = { p: -1, score: [0, 0] };
  for (let i = 0; i <= 8; i++) {
    for (let j = 0; j <= 8; j++) {
      const p = pois(i, xgHome) * pois(j, xgAway);
      if (i > j) pHome += p; else if (i === j) pDraw += p; else pAway += p;
      if (i + j > 2) over25 += p;
      if (i > 0 && j > 0) btts += p;
      if (p > best.p) best = { p, score: [i, j] };
    }
  }
  const total = pHome + pDraw + pAway;
  const pct = (x) => Math.round((x / total) * 100);
  return {
    xgHome: +xgHome.toFixed(2),
    xgAway: +xgAway.toFixed(2),
    topScore: best.score,
    topScoreProb: Math.round((best.p / total) * 100),
    pHome: pct(pHome),
    pDraw: pct(pDraw),
    pAway: pct(pAway),
    over25: pct(over25),
    btts: pct(btts),
  };
}

// ---------- Serveur ----------
const app = express();
app.use(express.static("public"));

const slimFixture = (f) => ({
  id: f.fixture.id,
  date: f.fixture.date,
  status: f.fixture.status.short,
  elapsed: f.fixture.status.elapsed,
  league: {
    id: f.league.id,
    season: f.league.season,
    name: f.league.name,
    country: f.league.country,
    logo: f.league.logo,
  },
  home: { id: f.teams.home.id, name: f.teams.home.name, logo: f.teams.home.logo, goals: f.goals.home },
  away: { id: f.teams.away.id, name: f.teams.away.name, logo: f.teams.away.logo, goals: f.goals.away },
});

// Tous les matchs d'un jour, dans le monde entier (1 requête, mise en cache 5 min)
app.get("/api/fixtures", async (req, res) => {
  const date = String(req.query.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return res.status(400).json({ error: "Date invalide (AAAA-MM-JJ)." });
  try {
    const data = await api("fixtures", { date, timezone: TZ }, 300);
    res.json(data.map(slimFixture));
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

// Pronostic détaillé d'un match + buteurs probables
app.get("/api/prediction/:id", async (req, res) => {
  const { league, season } = req.query;
  try {
    const [pred] = await api("predictions", { fixture: req.params.id }, 3600);
    if (!pred) return res.status(404).json({ error: "Pas de pronostic disponible pour ce match." });

    let scorers = [];
    let scorersNote = null;
    try {
      const top = await api("players/topscorers", { league, season }, 86400);
      const ids = [pred.teams.home.id, pred.teams.away.id];
      scorers = top
        .filter((p) => ids.includes(p.statistics[0]?.team?.id))
        .map((p) => {
          const s = p.statistics[0];
          const goals = s.goals.total || 0;
          const apps = s.games.appearences || 1;
          return {
            name: p.player.name,
            photo: p.player.photo,
            teamId: s.team.id,
            goals,
            apps,
            prob: Math.round((1 - Math.exp(-goals / apps)) * 100), // estimation simple
          };
        })
        .sort((a, b) => b.prob - a.prob)
        .slice(0, 8);
      if (!scorers.length) scorersNote = "Aucun joueur de ces équipes dans le classement des buteurs de ce championnat.";
    } catch (e) {
      scorersNote = /plan|season/i.test(e.message)
        ? "Buteurs indisponibles : le plan gratuit de l'API ne couvre pas la saison en cours."
        : "Buteurs indisponibles pour ce championnat.";
    }

    res.json({
      predictions: pred.predictions,
      teams: {
        home: { id: pred.teams.home.id, name: pred.teams.home.name, logo: pred.teams.home.logo, last5: pred.teams.home.last_5 },
        away: { id: pred.teams.away.id, name: pred.teams.away.name, logo: pred.teams.away.logo, last5: pred.teams.away.last_5 },
      },
      comparison: pred.comparison,
      model: poissonModel(pred.teams),
      scorers,
      scorersNote,
    });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

app.listen(PORT, () => console.log(`Application prête : http://localhost:${PORT}`));

