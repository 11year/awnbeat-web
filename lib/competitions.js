const { SITE_ORIGIN, APP_STORE_URL, html, webUrl, dateLabels, priceLabel, locationMap,
  customSections, actions, dialogs, header, footer, documentHtml, media } = require("./detail");
const { tournamentData, leagueData } = require("./competition-data");

const card = (title, body) => `<section class="competition-card glass"><h2>${html(title)}</h2>${body}</section>`;
const note = text => `<p class="muted">${html(text)}</p>`;
const label = value => String(value || "").replaceAll("_", " ").replace(/^./, ch => ch.toUpperCase());
const joinButton = text => `<button type="button" class="join" id="join-event">${html(text)}</button>`;

function tabs(pages) {
  return `<nav class="competition-tabs" aria-label="Competition sections">${pages.map(([name], i) =>
    `<a href="#${name.toLowerCase()}"${i ? "" : ' aria-current="page"'}>${name}</a>`).join("")}</nav>
    ${pages.map(([name, content]) => `<section class="competition-panel" id="${name.toLowerCase()}" aria-label="${name}">${content}</section>`).join("")}`;
}

function dateLine(start, end, zone, showTime = false) {
  if (!Number.isFinite(Date.parse(start))) return "";
  const [day, time] = dateLabels(new Date(start), new Date(end || start), zone);
  return showTime ? day + " · " + time : day;
}

function matches(games, zone) {
  return games.map(game => {
    const date = dateLine(game.start_time, null, game.event?.timezone || zone, true);
    const meta = [date, game.location, label(game.status)].filter(Boolean).join(" · ");
    const side = (name, score) => `<div class="match-side${name && name === game.winner ? " winner" : ""}"><span>${html(name || "TBD")}</span><strong>${html(score)}</strong></div>`;
    const body = side(game.home, game.home_score) + side(game.away, game.away_score)
      + (meta ? `<p class="muted">${html(meta)}</p>` : "");
    return game.event ? `<a class="match" href="/web/events/${encodeURIComponent(game.event.id)}">${body}</a>` : `<div class="match">${body}</div>`;
  }).join("");
}

function standingsTable(rows) {
  if (!rows.length) return note("Standings will appear after teams are registered.");
  return `<table class="standings"><thead><tr><th>Team</th><th scope="col">W</th><th scope="col">L</th><th scope="col">Pts</th></tr></thead>
    <tbody>${rows.map(row => `<tr><th scope="row">${html(row.team_name || row.name)}</th><td>${html(row.wins)}</td><td>${html(row.losses)}</td><td>${html(row.points)}</td></tr>`).join("")}</tbody></table>`;
}

function tournamentBoard(data, event) {
  if (data.state !== "ready") {
    const content = data.state === "signin" ? '<button class="competition-link" type="button" data-sign-in>Sign in to view teams and games</button>'
      : note(data.state === "error" ? "Tournament details could not be loaded. Please try again." : "Tournament details are unavailable.");
    return tabs([["Overview", card("Bracket", content)], ["Games", card("Games", content)]]);
  }
  const games = data.board.games || [];
  const rounds = new Map();
  for (const game of [...games].sort((a, b) => (a.round || 0) - (b.round || 0))) {
    const name = [game.division, label(game.stage), "Round " + game.round].filter(Boolean).join(" · ");
    if (!rounds.has(name)) rounds.set(name, []);
    rounds.get(name).push(game);
  }
  const bracket = [...rounds].map(([name, group]) => `<h3>${html(name)}</h3>${matches(group, event.timezone)}`).join("");
  const teamList = data.teams.map(t => `<li>${html(t.name)}</li>`).join("");
  const summary = [
    data.players_per_team && `${data.players_per_team} players per team`,
    data.duration_days && `${data.duration_days} ${data.duration_days === 1 ? "day" : "days"}`,
    label(data.format)
  ].filter(Boolean).join(" · ");
  const teams = `<details class="competition-card glass"><summary>Teams <span>${data.teams.length}${data.team_limit ? " / " + html(data.team_limit) : ""}</span></summary>
    ${teamList ? `<ul class="team-list">${teamList}</ul>` : note("No confirmed teams yet.")}</details>`;
  const schedule = [...games].sort((a,b) => (Date.parse(a.start_time) || Infinity) - (Date.parse(b.start_time) || Infinity));
  const standings = data.board.standings?.length ? card("Standings", standingsTable(data.board.standings)) : "";
  return tabs([["Overview", teams + card("Bracket", (summary ? note(summary) : "") + (bracket || note("The bracket hasn’t been published yet.")))],
    ["Games", card("Games", matches(schedule, event.timezone) || note("No games have been scheduled.")) + standings]]);
}

function tournamentPage(event, photos, data) {
  const attrs = `href="${APP_STORE_URL}" data-app-url="awnbeat://events/${html(event.id)}"`;
  const place = [...new Set([event.location_name, event.address, event.city, event.state].filter(Boolean))].join(", ");
  const link = webUrl(event.event_link);
  const about = (event.description ? `<p class="long-text">${html(event.description)}</p>` : "") + customSections(event, attrs)
    + (link ? `<a class="event-link" href="${html(link)}" rel="ugc noopener noreferrer">${html(link)}</a>` : "")
    + (place || (event.latitude != null && event.longitude != null) ? `<details><summary>Location</summary><p>${html(place)}</p>${locationMap(event, place).preview}</details>` : "");
  const open = !event.completed_at && Date.parse(event.start_time) > Date.now() && (data.status === "registration" || data.state === "signin");
  const price = priceLabel(event);
  return `<main class="phone competition tournament">${header}${media(event, photos)}<div class="content">
    <section class="competition-intro"><h1>${html(event.title)}</h1><p>${html(dateLine(event.start_time, event.end_time, event.timezone, true))}</p></section>
    ${about ? card("About", about) : ""}<div class="competition-actions">${actions(attrs, "tournament")}${open ? joinButton(price ? "Join · " + price : "Join") : ""}</div>
    <div id="competition-board"${data.state === "signin" ? ` data-event="${html(event.id)}"` : ""}>${tournamentBoard(data, event)}</div>
    ${footer}</div>${dialogs(attrs, SITE_ORIGIN + "/web/tournaments/" + event.id, "tournament")}</main>`;
}

async function tournamentResponse(req, res, event) {
  const partial = req.query?.board === "1";
  const token = partial && /^Bearer ([\w.-]+)$/.exec(req.headers?.authorization || "")?.[1];
  const data = await tournamentData(event.id, token, event.group_id).catch(() => ({ state: "error" }));
  if (data.state === "private" || (event.group_id && data.state === "error")) {
    res.statusCode = data.state === "private" ? 404 : 503;
    return res.end(documentHtml(null, {}, SITE_ORIGIN + "/events/" + event.id, null, "tournament"));
  }
  res.setHeader("Cache-Control", "private, no-store");
  if (partial) {
    res.setHeader("X-Registration-Closed", data.status === "registration" ? "0" : "1");
    res.statusCode = data.state === "error" ? 503 : 200;
    return res.end(tournamentBoard(data, event));
  }
  res.statusCode = 200;
  return res.end(documentHtml(event, {}, SITE_ORIGIN + "/events/" + event.id, photos => tournamentPage(event, photos, data), "tournament"));
}

function leaguePage(event, photos, data) {
  const { group, season, seasons, teams, games, standings } = data;
  const attrs = `href="${APP_STORE_URL}" data-app-url="awnbeat://groups/${html(group.id)}"`;
  const about = (event.description ? `<p class="long-text">${html(event.description)}</p>` : "")
    + (season?.rules ? `<h3>Rules</h3><p class="long-text">${html(season.rules)}</p>` : "")
    + (season?.location_name ? `<h3>Location</h3><p>${html([season.location_name, season.address].filter(Boolean).join(", "))}</p>` : "")
    + (season ? customSections(season, attrs) : "");
  const seasonPicker = seasons?.length > 1 ? `<details class="season-picker"><summary>Season</summary><nav aria-label="Seasons">${seasons.map(s =>
    `<a href="?season=${encodeURIComponent(s.id)}"${s.id === season?.id ? ' aria-current="page"' : ""}>${s.is_current_season ? "Current Season" : html(dateLine(s.season_starts_at, s.season_ends_at)) + " · Archived"}</a>`).join("")}</nav></details>` : "";
  let sections = card("About", about || note("League details will appear here.")) + note("No current season is available.");
  if (season) {
    const upcoming = games.filter(g => g.status === "live" || (g.status === "scheduled" && Date.parse(g.start_time) >= Date.now())).slice(0, 3);
    const highlights = `<dl class="season-totals"><div><dt>Teams</dt><dd>${teams.length}</dd></div><div><dt>Games</dt><dd>${games.length}</dd></div></dl>`;
    const overview = card("Season Highlights", highlights) + card("Upcoming Games", matches(upcoming) || note("No upcoming games."));
    const canJoin = season.is_current_season && season.status === "registration" && !season.rosters_locked && (!season.registration_closes_at || Date.parse(season.registration_closes_at) > Date.now());
    const fees = ["individual", "team"].filter(mode => [mode, "both"].includes(season.registration_mode)).map(mode =>
      `<p>${label(mode)} registration · ${html(priceLabel({price_cents: season[mode + "_fee_cents"], currency: season.currency}) || "Free")}</p>`).join("");
    const registration = canJoin ? fees + (season.registration_closes_at ? note("Closes " + dateLine(season.registration_closes_at, null, null, true)) : "") + joinButton("Register") : note("Registration is closed.");
    sections = tabs([["Overview", overview], ["Schedule", card("Schedule", matches(games) || note("No games have been scheduled."))],
      ["Standings", card("Standings", standingsTable(standings))], ["Teams", card("Teams", teams.length ? `<ul class="team-list">${teams.map(t => `<li>${html(t.name)}</li>`).join("")}</ul>` : note("No registered teams yet."))],
      ["About", card("About", about || note("No league description yet.")) + actions(attrs, "league")], ["Register", card("Registration", registration)]]);
  }
  return `<main class="phone competition league">${header}${media(event, photos)}<div class="content">
    <section class="competition-intro"><p>${html([group.city, season?.sport].filter(Boolean).join(" | "))}</p><h1>${html(event.title)}</h1>
    ${season ? `<p>${html(dateLine(season.season_starts_at, season.season_ends_at))}</p>` : ""}</section>
    ${seasonPicker}${sections}${season ? "" : actions(attrs, "league")}${footer}</div>${dialogs(attrs, SITE_ORIGIN + "/web/leagues/" + group.id, "league")}</main>`;
}

async function leagueResponse(id, res, dedicated, seasonId) {
  let data;
  try { data = await leagueData(id, seasonId); }
  catch (error) {
    if (!dedicated) return false;
    res.statusCode = 503;
  }
  if (!data && !dedicated) return false;
  const url = SITE_ORIGIN + "/groups/" + id;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  if (!data) {
    if (res.statusCode !== 503) res.statusCode = 404;
    res.end(documentHtml(null, {}, url, null, "league"));
    return true;
  }
  const { group, season } = data;
  const event = { id, title: group.name, description: group.description || group.bio, image_url: webUrl(group.cover_photo_url) || group.photo_url,
    category: { slug: season?.sport }, background_theme: season?.background_theme };
  res.statusCode = 200;
  res.end(documentHtml(event, {}, url, photos => leaguePage(event, photos, data), "league"));
  return true;
}
module.exports = { leagueResponse, tournamentResponse };
