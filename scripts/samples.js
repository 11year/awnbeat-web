const { documentHtml } = require("../lib/detail");
const { leaguePage, groupPage, tournamentPage } = require("../lib/competitions");
const { detailPage } = require("../api/event");
module.exports = async function sample(id, res) {
  const { samples } = await import("../assets/home/preview.js");
  const item = ["DFW", "Austin", "Houston", "San Antonio"].flatMap(samples).find((i) => i.id === id);
  if (!item) return res.status(404).end();
  const kind = item.kind.slice(0, -1).toLowerCase();
  const record = {
    ...item,
    name: item.title,
    is_free: true,
    visibility: "public",
    status: "published",
    category: { slug: item.activities[0].toLowerCase() },
  };
  const photos = item.image ? [item.image] : [];
  const teams = ["The Comets", "Side Out", "Lightning", "Big D"].map((name) => ({ name }));
  const games = [
    {
      home: teams[0].name,
      away: teams[1].name,
      start_time: item.start_time,
      status: "scheduled",
      location: item.location_name,
      round: 1,
    },
  ];
  const season = {
    sport: item.activities[0],
    season_starts_at: item.start_time,
    season_ends_at: new Date((Date.parse(item.start_time) || Date.now()) + 60 * 86400000).toISOString(),
    is_current_season: true,
    status: "registration",
    registration_mode: "both",
    location_name: item.location_name,
    minimum_players: 7,
    default_roster_cap: 12,
    individual_fee_cents: 0,
    team_fee_cents: 0,
  };
  const pages = {
    event: () => detailPage(record, { name: "Jordan Lee" }, photos, []),
    group: () => groupPage(record, photos, []),
    league: () =>
      leaguePage(record, photos, {
        group: record,
        season,
        seasons: [season],
        divisions: [{ name: "Recreational" }],
        teams,
        games,
        standings: teams.map((t) => ({ ...t, wins: 0, losses: 0, points: 0 })),
      }),
    tournament: () =>
      tournamentPage(record, photos, {
        state: "ready",
        status: "registration",
        players_per_team: 2,
        format: "single_elimination",
        teams,
        board: { games },
      }),
  };
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    documentHtml(record, {}, "/sample/" + id, pages[kind], kind)
      .replace('<script defer src="/assets/event-detail/auth.js"></script>', "")
      .replace('name="robots" content="index', 'name="robots" content="noindex'),
  );
};
