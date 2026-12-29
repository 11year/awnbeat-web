module.exports = async function sample(id, res) {
  const { samples } = await import("../assets/home/preview.js");
  const item = ["DFW", "Austin", "Houston", "San Antonio"].flatMap(samples).find((i) => i.id === id);
  if (!item) return res.status(404).end();
  const [{ documentHtml }, { leaguePage, groupPage, tournamentPage }, { detailPage }] = await Promise.all([
    import("../lib/detail.mjs"),
    import("../lib/competitions.mjs"),
    import("../lib/event.mjs"),
  ]);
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
  const season = {
    sport: item.activities[0],
    season_starts_at: item.start_time,
    season_ends_at: new Date((Date.parse(item.start_time) || Date.now()) + 60 * 86400000).toISOString(),
    is_current_season: true,
    status: "registration",
    registration_mode: "both",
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
        divisions: [{ name: "Recreational" }],
      }),
    tournament: () =>
      tournamentPage(record, photos, {
        state: "ready",
        status: "registration",
        players_per_team: 2,
        format: "single_elimination",
      }),
  };
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    documentHtml(record, {}, "/sample/" + id, pages[kind], kind)
      .replace('<script defer src="/assets/event-detail/auth.js"></script>', "")
      .replace('name="robots" content="index', 'name="robots" content="noindex'),
  );
};
