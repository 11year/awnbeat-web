const { browserAuthConfig, readListingDetail } = require("../api/_supabase");

async function read(path, params, { token, rpc } = {}) {
  const { url, key } = browserAuthConfig();
  if (!key) throw new Error("Public project configuration unavailable");
  const suffix = rpc ? "" : "?" + new URLSearchParams(params);
  const response = await fetch(url + "/rest/v1/" + path + suffix, {
    method: rpc ? "POST" : "GET",
    headers: { apikey: key, Authorization: "Bearer " + (token || key), "Content-Type": "application/json" },
    body: rpc ? JSON.stringify(params) : undefined
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw Object.assign(new Error(error.message || "Competition lookup failed"), { status: response.status, code: error.code });
  }
  return response.json();
}

async function tournamentData(eventId, token, groupId) {
  if (groupId) {
    const groups = await read("groups", { id: "eq." + groupId, visibility: "eq.public", select: "id", limit: 1 });
    if (!groups.length) return { state: "private" };
  }
  try {
    const data = await read("rpc/get_web_tournament", { p_event_id: eventId }, { rpc: true });
    if (!data) return { state: "missing" };
    const [info] = await read("tournaments", { event_id: "eq." + eventId, limit: 1, select: "division_names" }, { token })
      .catch(() => []);
    return { ...data, ...info, state: "ready" };
  } catch (error) {
    if (error.status !== 404) throw error;
  }
  // Earlier database versions expose the spectator board by tournament ID only.
  try {
    const [row] = await read("tournaments", { event_id: "eq." + eventId, limit: 1,
      select: "id,status,team_limit,players_per_team,duration_days,format" }, { token });
    if (!row) return { state: "missing" };
    const board = await read("rpc/get_shared_spectator", { p_kind: "tournament", p_id: row.id }, { rpc: true });
    if (!board || board.is_private !== false) return { state: "missing" };
    const teams = await read("tournament_teams", { tournament_id: "eq." + row.id,
      select: "name,seed", status: "in.(confirmed,eliminated,champion)", order: "seed.asc.nullslast,name.asc" }, { token });
    return { ...row, board, teams, state: "ready" };
  } catch (error) {
    if (!token && [401, 403].includes(error.status)) return { state: "signin" };
    throw error;
  }
}

async function leagueData(id, seasonId) {
  const [group] = await readListingDetail("id,name,description,bio,city,type,category,tags,cover_photo_url,photo_url,links",
    select => read("groups", { id: "eq." + id, visibility: "eq.public", limit: 1, select }));
  if (!group || ![group.type, group.category, ...(group.tags || [])].some(v => String(v).trim().toLowerCase() === "league")) return null;
  const external = group.listing_source === "external";
  const columns = "id,is_current_season,sport,season_starts_at,season_ends_at,status,rules,rosters_locked,registration_mode,registration_closes_at,individual_fee_cents,team_fee_cents,currency,location_name,address,custom_sections,background_theme";
  const lookup = select => read("leagues", {
    group_id: "eq." + id, or: "(is_current_season.eq.true,status.eq.completed)", order: "season_starts_at.desc", select,
  });
  const seasons = await lookup(columns + ",skill_level,minimum_players,default_roster_cap")
    .catch(error => {
      if (["42703", "PGRST204"].includes(error.code)) return lookup(columns);
      throw error;
    })
    .catch(error => {
      if (external) return [];
      throw error;
    });
  const season = (seasonId && seasons.find(s => s.id === seasonId)) || seasons.find(s => s.is_current_season);
  if (!season) return { group, seasons };
  const scope = { league_id: "eq." + season.id };
  const divisionLookup = read("league_divisions", { ...scope, select: "name", order: "sort_order.asc" }).catch(() => []);
  if (external) return { group, seasons, season, divisions: await divisionLookup };
  const [teams, games, standings, divisions] = await Promise.all([
    read("league_teams", { ...scope, select: "id,name,status", status: "neq.withdrawn", approval_status: "eq.approved", order: "name.asc" }),
    read("league_games", { ...scope, select: "home_team_id,away_team_id,home_score,away_score,status,event:events!league_games_event_id_fkey!inner(id,start_time,location_name,timezone)",
      "event.visibility": "eq.public", "event.status": "eq.published", order: "created_at.asc" }),
    read("league_standings", { ...scope, select: "team_name,wins,losses,ties,points", order: "points.desc,point_differential.desc,wins.desc,team_name.asc" }),
    divisionLookup,
  ]);
  const names = new Map(teams.map(t => [t.id, t.name]));
  const schedule = games.map(g => ({ ...g, home: names.get(g.home_team_id), away: names.get(g.away_team_id),
    start_time: g.event.start_time, location: g.event.location_name })).sort((a,b) => Date.parse(a.start_time) - Date.parse(b.start_time));
  return { group, seasons, season, divisions, teams, games: schedule, standings };
}

async function groupData(id) {
  const [group] = await readListingDetail("id,name,description,bio,city,state,links,cover_photo_url,photo_url,members_count,type,category",
    select => read("groups", { id: "eq." + id, visibility: "eq.public", limit: 1, select }));
  if(!group || group.type==="league") return null;
  const events = await readListingDetail("id,title,start_time,end_time,timezone,city,event_type,price_cents,is_free,pay_what_you_can,background_theme,image_url,category:categories!events_category_id_fkey(slug)",
    select => read("events", { group_id: "eq." + id, visibility: "eq.public", status: "eq.published",
      select, start_time: "gte." + new Date().toISOString(), order: "start_time.asc", limit: 40 }));
  return {group,events};
}
module.exports = { tournamentData, leagueData, groupData };
