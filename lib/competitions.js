const { previewCard } = require("../assets/home/cards.js");
const { normalize } = require("../assets/home/catalog.js");
const { SITE_ORIGIN, APP_STORE_URL, html, webUrl, dateLabels, priceLabel, locationMap,
  actions, dialogs, header, footer, documentHtml, media, externalListingPage,
  listingAttribution, visitLink } = require("./detail");
const { tournamentData, leagueData, groupData } = require("./competition-data");

const card = (title, body) => `<section class="competition-card glass"><h2>${html(title)}</h2>${body}</section>`;
const note = text => `<p class="muted">${html(text)}</p>`;
const label = value => String(value || "").replaceAll("_", " ").replace(/^./, ch => ch.toUpperCase());
const joinButton = text => `<button type="button" class="join" id="join-event">${html(text)}</button>`;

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

function tournamentHighlights(data, event) {
  const listed = (...names) => (Array.isArray(event.custom_sections) ? event.custom_sections : [])
    .find(section => section?.kind !== "poll" && names.includes(section?.title?.trim().toLowerCase()) && section?.text?.trim())?.text;
  return highlights("Tournament Highlights", [
    ["Divisions", data.division_names?.join(" · ") || listed("divisions", "division")],
    ["Tournament Format", label(data.format) || listed("tournament format", "format")],
    ["Registration Costs", listed("registration costs", "registration cost", "registration fees", "entry fee") || priceLabel(event) || (event.is_free ? "Free" : "")],
    ["Prize Pool or Reward", listed("prize pool", "prize", "reward", "prize pool/reward", "prize pool or reward")],
    ["Team Size", data.players_per_team > 0 ? `${data.players_per_team} ${data.players_per_team === 1 ? "player" : "players"} per team` : listed("team sizes", "team size", "players per team")],
    ...(data.duration_days > 0 ? [["Duration", `${data.duration_days} ${data.duration_days === 1 ? "day" : "days"}`]] : []),
  ]);
}


function summary(event, photos, kind, lines, buttons) {
  return `<section class="summary" data-kind="${kind}" data-id="${html(event.id)}">${media(event, photos)}
    <div class="competition-intro"><strong>${kind}</strong><h1>${html(event.title)}</h1>
    ${lines.filter(Boolean).map(text=>`<p>${html(text)}</p>`).join("")}
    <div class="competition-actions">${buttons}</div></div></section>`;
}

function competitionPage(event, photos, { kind, city, activity, dates, description, primary, attrs, webLink, overview }) {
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
    ${overview}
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
    overview: !external && data.state === "signin"
      ? `<div id="tournament-highlights" data-event="${html(event.id)}">${tournamentHighlights(data, event)}</div>`
      : tournamentHighlights(data, event),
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
    return res.end(tournamentHighlights(data, event));
  }
  res.statusCode = 200;
  return res.end(documentHtml(event, {}, SITE_ORIGIN + "/events/" + event.id, photos => tournamentPage(event, photos, data), "tournament"));
}

function leaguePage(event, photos, data) {
  const { group, season, divisions = [] } = data;
  const external = event.listing_source === "external";
  const attrs = `href="${APP_STORE_URL}" data-app-url="awnbeat://groups/${html(group.id)}"`;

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
  const overview = highlights("League Highlights", [
    ["Skill Division", divisions.map(d => d.name).filter(Boolean).join(" · ") || season?.skill_level],
    ["Team Sizes", sizes],
    ["Individual Registration Fee", fee("individual")],
    ["Team Registration Fee", fee("team")],
  ]);
  let primary;
  if (external) {
    primary = visitLink(event, "league");
  } else if (!season) {
    primary = note("No current season is available.");
  } else if (season.is_current_season && season.status === "registration" && !season.rosters_locked
    && (!season.registration_closes_at || Date.parse(season.registration_closes_at) > Date.now())) {
    const deadline = dateLine(season.registration_closes_at, null, null, true);
    primary = joinButton("Join") + (deadline ? note("Registration closes " + deadline) : "");
  } else {
    primary = note("Registration closed");
  }
  return competitionPage(event, photos, {
    kind: "league", city: group.city, activity: season?.sport || group.category, description: event.description || group.bio,
    dates: season && dateLine(season.season_starts_at, season.season_ends_at),
    primary, attrs, webLink: SITE_ORIGIN + "/web/leagues/" + group.id, overview,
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
  const { group } = data;
  const event = { ...group, id, title: group.name, description: group.description || group.bio,
    image_url: webUrl(group.cover_photo_url) || group.photo_url,
    category: { slug: data.season?.sport || group.category } };
  res.statusCode = 200;
  res.end(documentHtml(event, {}, url, photos => leaguePage(event, photos, data), "league"));
  return true;
}
module.exports = { leagueResponse, tournamentResponse, groupResponse, groupPage, leaguePage, tournamentPage };
