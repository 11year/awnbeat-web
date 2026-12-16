const { fetchPublicEvent, fetchHost, fetchGuestPreview } = require("./_supabase");
const { SITE_ORIGIN, APP_STORE_URL, html, webUrl, priceLabel, dateLabels, calendarFile, icon, media, customSections, locationMap, actions, dialogs, header, footer, documentHtml, externalListingPage } = require("../lib/detail");
const { tournamentResponse } = require("../lib/competitions");

function recurrence(event) {
  if (!event.is_recurring) return "";
  const names = { daily: "Daily", weekdays: "Weekdays (Mon–Fri)", weekly: "Weekly", biweekly: "Bi-Weekly", monthly: "Monthly" };
  let label = Object.hasOwn(names, event.recurrence_rule) && names[event.recurrence_rule];
  if (!label) return "";
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  if (["weekly", "biweekly"].includes(event.recurrence_rule) && Array.isArray(event.recurrence_weekdays)) {
    const selected = [...event.recurrence_weekdays].sort().map(n => days[n-1]).filter(Boolean);
    if (selected.length) label += " · " + selected.join(", ");
  }
  if (event.recurrence_rule === "monthly" && event.recurrence_month_day) label += " · Day " + event.recurrence_month_day;
  return `<section><strong>Repeats: ${html(label)}</strong><p class="note">Each occurrence has its own guest list.</p></section>`;
}

function avatarLabel(name, photo) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(n => Array.from(n)[0]).join("").toUpperCase();
  const src = webUrl(photo);
  return `<span class="avatar" aria-hidden="true">${html(initials)}${src ? `<img src="${html(src)}" alt="">` : ""}</span>`;
}

function guestPreview(count, guests) {
  const total = Math.max(0, Number(count) || 0);
  if (!total) return "";
  const avatars = Array.from({length: Math.min(3, total)}, (_, i) => {
    const user = guests[i]?.user;
    return avatarLabel(user?.name || `Guest ${i+1}`, user?.photo_url);
  });
  if (total > 3) avatars.push(`<span class="avatar">+${total - 3}</span>`);
  return `<span class="guests">${avatars.join("")}</span>`;
}

function detailPage(event, host, photos, guests) {
  const start = Date.parse(event.start_time);
  const end = Date.parse(event.end_time);
  const active = !event.completed_at && !((Number.isFinite(end) ? end : start) < Date.now());
  const canJoin = active && start > Date.now();
  const dates = Number.isFinite(start) && dateLabels(new Date(start), new Date(end), event.timezone);
  const address = event.address?.trim();
  const venue = event.location_name?.trim();
  const location = venue && venue.toLowerCase() !== address?.toLowerCase() ? venue : event.city;
  const place = [...new Set([location, address, event.city, event.state].filter(Boolean))].join(", ");
  const map = locationMap(event, place);
  const mapsUrl = map.url;
  const appAttrs = `href="${APP_STORE_URL}" data-app-url="awnbeat://events/${html(event.id)}"`;
  const hostName = host.name || "Event host";
  const hostLabel = avatarLabel(hostName, host.photoUrl) + html(hostName);
  const price = priceLabel(event);
  const link = webUrl(event.event_link);
  const count = event.attendee_count;
  const webLink = `${SITE_ORIGIN}/web/events/${event.id}`;
  if (event.listing_source === "external") {
    const activity = event.category?.slug?.replace(/[-_]/g, " ").replace(/\b\w/g, letter => letter.toUpperCase());
    return externalListingPage(event, photos, { kind: "event", description: event.description,
      metadata: [activity, place, dates && dates.join(" · "), price], webLink, appAttrs,
      details: place ? map.preview : "" });
  }
  return `<main class="phone ${canJoin ? "active" : ""}">
    ${header}
    ${media(event, photos)}
    <div class="content">
      <section class="intro"><h1>${html(event.title || "Awnbeat event")}</h1>
        ${event.short_description ? `<p class="short">${html(event.short_description)}</p>` : ""}
        ${dates || place ? `<div class="schedule glass">
          ${dates ? `<a download="event.ics" aria-label="Add event to calendar" href="${html(calendarFile(event, new Date(start), new Date(end), place))}"><time datetime="${html(event.start_time)}">${html(dates[0])}</time><span>${html(dates[1])}</span></a>` : ""}
          ${place ? `<a class="venue" href="${html(mapsUrl)}">${html(location)}<span>${html(address)}</span></a>` : ""}
        </div>` : ""}</section>
      <div class="host-row">${host.path ? `<a class="host" href="${html(host.path)}">${hostLabel}</a>` : `<span class="host">${hostLabel}</span>`}${price ? `<strong class="price">${html(price)}</strong>` : ""}</div>
      ${actions(appAttrs)}
      ${event.description?.trim() ? `<section class="about"><h2>Details</h2><p class="long-text">${html(event.description.trim())}</p></section>` : ""}
      ${customSections(event, appAttrs)}
      ${link ? `<a class="event-link" href="${html(link)}" rel="ugc noopener noreferrer">${html(link)}</a>` : ""}
      ${recurrence(event)}
      <a class="attendance glass" ${appAttrs} aria-label="View joined guests in Awnbeat"><span>Joined</span>${guestPreview(count, guests)}<span class="count">${count != null ? html(count) + (event.capacity > 0 ? "/" + html(event.capacity) : "") : ""} ›</span></a>
      ${active ? map.preview : ""}
      ${footer}
    </div>
    ${canJoin ? `<div class="join-bar"><a class="join" href="/dashboard/?join=${encodeURIComponent(event.id)}">Join on web</a></div>` : ""}
    ${dialogs(appAttrs, webLink)}
  </main>`;
}

module.exports = async function handler(req, res) {
  const id = String(req.query?.eventId || "").trim();
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  try {
    const event = id && await fetchPublicEvent(id, { detail: true });
    if (event?.event_type === "tournament") return await tournamentResponse(req, res, event);
    if (event && req.query?.kind !== "tournament") {
      const [host, guests] = event.listing_source === "external" ? [{}, []] : await Promise.all([
        fetchHost(event.creator_id, event.group_id).catch(() => ({})),
        event.attendee_count > 0 ? fetchGuestPreview(event.id).catch(() => []) : []
      ]);
      const body = documentHtml(event, host, `${SITE_ORIGIN}/events/${event.id}`, photos => detailPage(event, host, photos, guests));
      res.setHeader("Cache-Control", "public, s-maxage=60, must-revalidate");
      res.statusCode = 200;
      return res.end(body);
    }
    res.statusCode = 404;
  } catch {
    res.statusCode = 500;
  }
  res.end(documentHtml(null, {}, `${SITE_ORIGIN}/events/${encodeURIComponent(id)}`, null, req.query?.kind === "tournament" ? "tournament" : "event"));
};

module.exports.detailPage = detailPage;
