const { previewCard } = require("../assets/home/cards.js");
const { normalize } = require("../assets/home/catalog.js");
const { SITE_ORIGIN, APP_STORE_URL, html, webUrl, dateLabels, priceLabel, locationMap,
  customSections, actions, dialogs, header, footer, documentHtml, media, externalListingPage,
  listingAttribution, visitLink } = require("./detail");
const { tournamentData, leagueData, groupData } = require("./competition-data");

const card = (title, body) => `<section class="competition-card glass"><h2>${html(title)}</h2>${body}</section>`;
const note = text => `<p class="muted">${html(text)}</p>`;
const label = value => String(value || "").replaceAll("_", " ").replace(/^./, ch => ch.toUpperCase());
const joinButton = text => `<button type="button" class="join" id="join-event">${html(text)}</button>`;
const disclosure = (id, title, content) => `<details class="competition-card glass" id="${id}">
  <summary>${html(title)}</summary><div class="disclosure-content">${content}</div></details>`;

function highlights(title, rows) {
  return card(title, `<dl class="competition-highlights">${rows.map(([name, value]) =>
    `<div><dt>${html(name)}</dt><dd>${html(value || "Not listed")}</dd></div>`).join("")}</dl>`);
}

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
  const attrs = `href="${APP_STORE_URL}" data-app-url="awnbeat://events/${html(event.id)}"`;
  const place = [...new Set([event.location_name,event.address,event.city,event.state].filter(Boolean))].join(", ");
  const link = webUrl(event.event_link);
  const listed = (...names) => (Array.isArray(event.custom_sections) ? event.custom_sections : [])
    .find(section => section?.kind !== "poll" && names.includes(section?.title?.trim().toLowerCase()) && section?.text?.trim())?.text;
  const overview = highlights("Tournament Highlights", [
    ["Divisions", data.division_names?.join(" · ") || listed("divisions", "division")],
    ["Tournament Format", label(data.format) || listed("tournament format", "format")],
    ["Registration Costs", listed("registration costs", "registration cost", "registration fees", "entry fee") || priceLabel(event) || (event.is_free ? "Free" : "")],
    ["Prize Pool or Reward", listed("prize pool", "prize", "reward", "prize pool/reward", "prize pool or reward")],
    ["Team Size", data.players_per_team > 0 ? `${data.players_per_team} ${data.players_per_team === 1 ? "player" : "players"} per team` : listed("team sizes", "team size", "players per team")],
    ...(data.duration_days > 0 ? [["Duration", `${data.duration_days} ${data.duration_days === 1 ? "day" : "days"}`]] : []),
  ]);
  const details = customSections(event, attrs) + (link && event.listing_source !== "external"
    ? `<a class="event-link" href="${html(link)}" rel="ugc noopener noreferrer">Event website</a>` : "");
  const information = `<div id="information">${overview}</div>`
    + (details ? disclosure("details", "Tournament information", details) : "")
    + (place ? disclosure("map", "Location", note(place) + locationMap(event, place).preview) : "");
  if (event.listing_source === "external") return information;

  if (data.state !== "ready") {
    const content = data.state === "signin" ? '<button class="competition-link" type="button" data-sign-in>Sign in to view teams and games</button>'
      : note(data.state === "error" ? "Tournament details could not be loaded. Please try again." : "Tournament details are unavailable.");
    return information + disclosure("teams", "Teams and games", content);
  }
  const games = data.board?.games || [];
  const rounds = new Map();
  for (const game of [...games].sort((a, b) => (a.round || 0) - (b.round || 0))) {
    const name = [game.division, label(game.stage), "Round " + game.round].filter(Boolean).join(" · ");
    if (!rounds.has(name)) rounds.set(name, []);
    rounds.get(name).push(game);
  }
  const bracket = [...rounds].map(([name, group]) => `<h3>${html(name)}</h3>${matches(group, event.timezone)}`).join("");
  const teamList = data.teams.map(t => `<li>${html(t.name)}</li>`).join("");
  const teamCount = data.teams.length + (data.team_limit ? " / " + data.team_limit : "");
  const teams = disclosure("teams", `Teams (${teamCount})`,
    teamList ? `<ul class="team-list">${teamList}</ul>` : note("No confirmed teams yet."));
  const schedule = [...games].sort((a,b) => (Date.parse(a.start_time) || Infinity) - (Date.parse(b.start_time) || Infinity));
  const standings = data.board?.standings?.length ? disclosure("standings", "Standings", standingsTable(data.board.standings)) : "";
  return information + teams
    + disclosure("bracket", "Bracket", bracket || note("The bracket hasn’t been published yet."))
    + disclosure("games", "Games", matches(schedule, event.timezone) || note("No games have been scheduled."))
    + standings;
}


function summary(event, photos, kind, lines, buttons) {
  return `<section class="summary" data-kind="${kind}" data-id="${html(event.id)}">${media(event, photos)}
    <div class="competition-intro"><strong>${kind}</strong><h1>${html(event.title)}</h1>
    ${lines.filter(Boolean).map(text=>`<p>${html(text)}</p>`).join("")}
    <div class="competition-actions">${buttons}</div></div></section>`;
}

function competitionPage(event, photos, { kind, city, activity, dates, description, primary, attrs, webLink, sections }) {
  const external = event.listing_source === "external";
  return `<main class="phone competition competition-overview ${kind}">${header}<div class="content">
    <section class="competition-identity">
      ${media(event, photos)}
      <div class="competition-intro">
        <strong>${label(kind)}${city ? " · " + html(city) : ""}</strong>
        <h1>${html(event.title)}</h1>
        ${description?.trim() ? `<p class="competition-description">${html(description.trim())}</p>` : ""}
        ${dates ? `<p>${html(dates)}</p>` : ""}
        <div class="competition-toolbar">
          ${activity ? `<span class="competition-activity">${html(activity)}</span>` : ""}
          ${actions(attrs, kind)}
        </div>
        ${primary ? `<div class="competition-cta">${primary}</div>` : ""}
      </div>
      ${external ? listingAttribution(event) : ""}
    </section>
    ${sections}
    ${footer}</div>${dialogs(attrs, webLink, kind)}</main>`;
}

function tournamentPage(event, photos, data) {
  const attrs = `href="${APP_STORE_URL}" data-app-url="awnbeat://events/${html(event.id)}"`;
  const open = !event.completed_at && Date.parse(event.start_time)>Date.now() && (data.status==="registration" || data.state==="signin");
  const external = event.listing_source === "external";
  return competitionPage(event, photos, {
    kind: "tournament", city: [event.city, event.state].filter(Boolean).join(", "),
    activity: label(event.category?.slug?.replaceAll("-", " ")), description: event.description || event.short_description,
    dates: dateLine(event.start_time, event.end_time, event.timezone, true),
    primary: external ? visitLink(event, "tournament") : open ? joinButton("Join") : note("Registration closed"),
    attrs, webLink: SITE_ORIGIN + "/web/tournaments/" + event.id,
    sections: `<div id="competition-board"${!external && data.state === "signin" ? ` data-event="${html(event.id)}"` : ""}>${tournamentBoard(data,event)}</div>`,
  });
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
  const { group, season, seasons, divisions = [], teams = [], games = [], standings = [] } = data;
  const external = event.listing_source === "external";
  const attrs = `href="${APP_STORE_URL}" data-app-url="awnbeat://groups/${html(group.id)}"`;
  const seasonPicker = seasons?.length > 1 ? `<details class="season-picker"><summary>Season</summary><nav aria-label="Seasons">${seasons.map(s =>
    `<a href="?season=${encodeURIComponent(s.id)}"${s.id === season?.id ? ' aria-current="page"' : ""}>${s.is_current_season ? "Current Season" : html(dateLine(s.season_starts_at, s.season_ends_at)) + " · Archived"}</a>`).join("")}</nav></details>` : "";

  function fee(mode) {
    if (!season) return "";
    if (season.registration_mode && ![mode, "both"].includes(season.registration_mode)) return "Not offered";
    const cents = season[mode + "_fee_cents"];
    return cents === 0 ? "Free" : priceLabel({price_cents: cents, currency: season.currency});
  }

  const min = season?.minimum_players;
  const max = season?.default_roster_cap;
  const sizes = min > 0 && max > min ? `${min}–${max} players`
    : min > 0 && min === max ? `${max} ${max === 1 ? "player" : "players"}`
    : max > 0 ? `Up to ${max} per team` : min > 0 ? `At least ${min} players` : "";
  let sections = seasonPicker + `<div id="information">${highlights("League Highlights", [
    ["Skill Division", divisions.map(d => d.name).filter(Boolean).join(" · ") || season?.skill_level],
    ["Team Sizes", sizes],
    ["Individual Registration Fee", fee("individual")],
    ["Team Registration Fee", fee("team")],
  ])}</div>`;
  let primary = external ? visitLink(event, "league") : "";

  if (season) {
    const rules = (season.rules ? `<p class="long-text">${html(season.rules)}</p>` : "") + customSections(season, attrs);
    const place = [season.location_name,season.address,group.city].filter(Boolean).join(", ");
    if (rules) sections += disclosure("rules", "League information", rules);
    if (place) sections += disclosure("map", "Location", note(place) + locationMap(season, place).preview);
    if (!external) {
      const canJoin = season.is_current_season && season.status === "registration" && !season.rosters_locked
        && (!season.registration_closes_at || Date.parse(season.registration_closes_at) > Date.now());
      primary = canJoin ? joinButton("Join") : note("Registration closed");
      const registration = canJoin ? [
        ...["individual", "team"].filter(mode => [mode, "both"].includes(season.registration_mode))
          .map(mode => note(`${label(mode)} registration · ${fee(mode) || "Fee not listed"}`)),
        season.registration_closes_at && note("Closes " + dateLine(season.registration_closes_at, null, null, true)),
      ].filter(Boolean).join("") : note("Registration is closed.");
      if (registration) sections += disclosure("register", "Registration", registration);
      sections += disclosure("schedule", "Schedule", matches(games) || note("No games have been scheduled."))
        + disclosure("standings", "Standings", standingsTable(standings))
        + disclosure("teams", `Teams (${teams.length})`, teams.length
          ? `<ul class="team-list">${teams.map(t => `<li>${html(t.name)}</li>`).join("")}</ul>` : note("No registered teams yet."));
    }
  } else if (!external) {
    sections += note("No current season is available.");
  }
  return competitionPage(event, photos, {
    kind: "league", city: group.city, activity: season?.sport || group.category, description: event.description || group.bio,
    dates: season && dateLine(season.season_starts_at, season.season_ends_at),
    primary, attrs, webLink: SITE_ORIGIN + "/web/leagues/" + group.id, sections,
  });
}

function groupPage(group,photos,events) {
  const attrs = `href="${APP_STORE_URL}" data-app-url="awnbeat://groups/${html(group.id)}"`;
  const place = [group.city,group.state].filter(Boolean).join(", ");
  const schedule = events.length ? '<div class="preview-grid">' + events.map(e=>{
    const item=normalize({...e, host:group.name,city:e.city||group.city},e.event_type==="tournament"?"Tournaments":"Events");
    return previewCard(item);
  }).join("") + "</div>" : "";
  if (group.listing_source === "external") {
    const event = { ...group, title: group.name, image_url: webUrl(group.cover_photo_url) || group.photo_url };
    return externalListingPage(event, photos, { kind: "community", description: group.description || group.bio,
      metadata: [group.category, place], webLink: SITE_ORIGIN + "/groups/" + group.id, appAttrs: attrs,
      details: schedule ? `<section><h2>Upcoming events</h2>${schedule}</section>` : "" });
  }
  const links = (group.links||[]).map(webUrl).filter(Boolean).map(url=>`<a class="event-link" rel="ugc noopener noreferrer" href="${html(url)}">${html(url)}</a>`).join("");
  const sections = tabs([
    ["Information",card("About the group",`<p class="long-text">${html(group.description || group.bio || group.name)}</p>`+links)],
    ["Events",card("Upcoming events",schedule || note("No upcoming events."))],
    ["Map",card("Location",note(place)+locationMap(group,place).preview)],
    ["Members",card("Members",'<div id="member-list">Sign in to view members.</div>')]
  ]);
  const buttons=actions(attrs,"group")+joinButton("Join");
  return `<main class="phone competition group">${header}<div class="content">
    ${summary({...group,title:group.name},photos,"Group",[place,group.members_count+" members"],buttons)}
    ${sections}${footer}</div>${dialogs(attrs,SITE_ORIGIN+"/groups/"+group.id,"group")}</main>`;
}

async function groupResponse(id,res) {
  const data=await groupData(id).catch(()=>null);
  if(!data) return false;
  const {group,events}=data;
  const event={...group,title:group.name,image_url:webUrl(group.cover_photo_url)||group.photo_url};
  res.setHeader("Content-Type","text/html; charset=utf-8");
  res.setHeader("Cache-Control","no-store");
  res.end(documentHtml(event,{},SITE_ORIGIN+"/groups/"+id,photos=>groupPage(group,photos,events),"group"));
  return true;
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
  const event = { ...group, id, title: group.name, description: group.description || group.bio,
    image_url: webUrl(group.cover_photo_url) || group.photo_url,
    category: { slug: season?.sport || group.category }, background_theme: season?.background_theme };
  res.statusCode = 200;
  res.end(documentHtml(event, {}, url, photos => leaguePage(event, photos, data), "league"));
  return true;
}
module.exports = { leagueResponse, tournamentResponse, groupResponse, groupPage, leaguePage, tournamentPage };
