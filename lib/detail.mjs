import { browserAuthConfig } from "../api/_supabase.js";
import { posthogSnippet } from "../api/_posthog.js";
import { listingOriginal, listingMediaCredit, sourceDomain, sourceURL } from "../assets/home/listing-source.js";

const SITE_ORIGIN = "https://awnbeat.com";
const APP_STORE_URL = "https://apps.apple.com/us/app/awnbeat/id6789319121";

function html(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}

function webUrl(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch { return ""; }
}

function priceLabel(event) {
  if (event.pay_what_you_can) return "Pay what you can";
  if (event.is_free || !(event.price_cents > 0)) return "";
  const amount = event.price_cents / 100;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency", currency: event.currency || "USD",
      minimumFractionDigits: Number.isInteger(amount) ? 0 : 2
    }).format(amount);
  } catch { return `$${amount.toFixed(2)}`; }
}

function dateLabels(start, end, zone) {
  let timeZone = zone || "America/Chicago";
  try { new Intl.DateTimeFormat("en-US", { timeZone }); }
  catch { timeZone = "America/Chicago"; }
  const date = new Intl.DateTimeFormat("en-US", { timeZone, month: "long", day: "numeric" });
  const time = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" });
  if (!(end > start)) return [date.format(start), time.format(start)];
  const sameDay = start.toLocaleDateString("en-US", { timeZone }) === end.toLocaleDateString("en-US", { timeZone });
  return sameDay ? [date.format(start), time.formatRange(start, end)]
    : [date.formatRange(start, end), `${time.format(start)} – ${time.format(end)}`];
}

function calendarFile(event, start, end, place) {
  const stamp = d => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const field = str => String(str || "").replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/[,;]/g, "\\$&");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Awnbeat//Events//EN", "BEGIN:VEVENT",
    `UID:${event.id}@awnbeat.com`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`];
  if (end > start) lines.push(`DTEND:${stamp(end)}`);
  lines.push(`SUMMARY:${field(event.title)}`, `LOCATION:${field(place)}`,
    `URL:${SITE_ORIGIN}/events/${event.id}`, "END:VEVENT", "END:VCALENDAR", "");
  return "data:text/calendar;charset=utf-8," + encodeURIComponent(lines.join("\r\n"));
}

const glyphs = {
  share: '<path d="M8 9H5a1 1 0 0 0-1 1v11h16V10a1 1 0 0 0-1-1h-3M12 15V2m-4 4 4-4 4 4"/>',
  more: '<g fill="currentColor" stroke="none"><circle cx="4" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="20" cy="12" r="1.8"/></g>',
  map: '<path d="m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3Zm7-3v17m6-14v17"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/>',
  bookmark: '<path d="M6 4h12v17l-6-4-6 4z"/>',
  planned: '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>',
};
function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphs[name]}</svg>`;
}

const sports = ["basketball", "volleyball", "pickleball", "paddle-ball", "tennis", "kickball", "soccer",
  "softball", "baseball", "cricket", "flag-football", "lacrosse", "hockey", "dance", "walking", "hiking",
  "climbing", "running", "cycling", "weightlifting", "calisthenics", "yoga"];
function media(event, photos) {
  const keywords = [event.category?.slug, event.image_url?.startsWith("asset:") && event.image_url, event.title]
    .filter(Boolean).join(" ").toLowerCase().replace(/_/g, "-");
  const sport = sports.find(s => keywords.includes(s)) || (/football/.test(keywords) && "flag-football")
    || (/\brun\b/.test(keywords) && "running");
  const fallback = sport ? `<img class="sticker" src="/assets/event-detail/activities/${sport}.webp" alt="">` : icon("calendar");
  if (!photos.length) return `<div class="activity">${fallback}</div>`;
  return `<div class="media"><div class="gallery">${photos.map((url, i) => {
    const slide = `<a class="slide" href="${html(url)}" aria-label="Open listing photo ${i + 1} full screen"><span class="activity">${fallback}</span><img class="photo" src="${html(url)}" alt=""></a>`;
    if (event.listing_source !== "external") return slide;
    const credit = listingMediaCredit(event, url, webUrl(event.image_url) === url);
    const label = credit ? html(sourceDomain(credit)) : "";
    return `<div class="sourced-slide">${slide}${credit ? `<a class="media-credit" href="${html(credit.href)}" rel="ugc noopener noreferrer" aria-label="Media source, ${label}">${label}</a>` : ""}</div>`;
  }).join("")}</div>
    ${photos.length > 1 ? `<button class="counter" aria-label="Next event photo">1 / ${photos.length}</button>` : ""}</div>`;
}

function listingAttribution(record) {
  const origin = listingOriginal(record);
  const note = record.external_listing_attribution?.note;
  return `<section class="listing-attribution" aria-label="Original source">
    <div>${origin ? `<span>Source: ${html(origin.name)}</span><a href="${html(origin.url.href)}" rel="ugc noopener noreferrer">View original <span aria-hidden="true">↗</span></a>` : "<span>Original source unavailable</span>"}</div>
    ${typeof note === "string" && note.trim() ? `<p>${html(note.trim())}</p>` : ""}
  </section>`;
}

function visitLink(record, kind) {
  const origin = listingOriginal(record)?.url;
  const links = Array.isArray(record.links) ? record.links : [];
  const destination = ["league", "tournament"].includes(kind)
    ? [record.event_link, ...links].map(sourceURL).find(Boolean) || origin
    : origin;
  return destination
    ? `<a class="join visit-link" href="${html(destination.href)}" rel="ugc noopener noreferrer">Visit Link</a>`
    : '<button class="join visit-link" type="button" disabled>Visit Link<span class="visually-hidden"> (source unavailable)</span></button>';
}

function eventControls(primary) {
  return `<div class="join-bar">
    ${primary}
    <div class="listing-controls" aria-label="Save or plan event" role="group">
      <button class="listing-control interest" type="button" aria-pressed="false">${icon("bookmark")}<span>Save</span></button>
      <button class="listing-control plan-event" type="button" aria-pressed="false">${icon("planned")}<span>Planned</span></button>
    </div>
  </div>`;
}

function externalListingPage(record, photos, { kind, metadata, description, webLink, appAttrs, details = "" }) {
  const summary = metadata.filter(Boolean).join(" · ");
  const primary = visitLink(record, kind);
  return `<main class="phone sourced-listing">
    ${header}
    ${media(record, photos)}
    <div class="content">
      <section class="sourced-intro"><h1>${html(record.title)}</h1>
        ${summary ? `<p class="sourced-metadata">${html(summary)}</p>` : ""}
        ${description?.trim() ? `<p class="long-text">${html(description.trim())}</p>` : ""}
      </section>
      ${listingAttribution(record)}
      ${actions(appAttrs, kind)}${details}${footer}
    </div>
    ${kind === "event" ? eventControls(primary) : `<div class="join-bar">${primary}</div>`}
    ${dialogs(appAttrs, webLink, kind)}
  </main>`;
}

function customSections(event, appAttrs) {
  return (Array.isArray(event.custom_sections) ? event.custom_sections : []).filter(s => s?.title).map(s => {
    if (s.kind === "poll") return `<section><p class="note">Poll</p><h2>${html(s.title)}</h2>${(Array.isArray(s.options) ? s.options : [])
      .map(o => `<a class="poll-option glass" ${appAttrs}>${html(o?.text)}</a>`).join("")}</section>`;
    return `<details class="section"><summary>${html(s.title)}</summary><p class="long-text">${html(s.text)}</p></details>`;
  }).join("");
}


function locationMap(event, place) {
  const lat = Number(event.latitude);
  const lng = Number(event.longitude);
  const coords = String(event.latitude ?? "").trim() !== "" && String(event.longitude ?? "").trim() !== ""
    && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const query = coords ? `${lat},${lng}` : place;
  // A centered basemap leaves the event annotation to the app's own artwork.
  const mapParams = new URLSearchParams({ [coords ? "ll" : "q"]: query, z: "16", output: "embed" });
  const mapsUrl = "https://maps.apple.com/?q=" + encodeURIComponent(query);
  return { url: mapsUrl, preview: `<div class="map" id="event-map">${query ? `
        <iframe title="Event location map" loading="lazy" tabindex="-1" src="https://maps.google.com/maps?${html(mapParams)}"></iframe>
        <a href="${html(mapsUrl)}" aria-label="Open event location in Maps">
          ${coords ? '<img class="event-map-pin" src="/assets/event-detail/collage-map-pin.webp" width="64" height="64" alt="">' :
            '<span class="map-search-link"><img src="/assets/event-detail/collage-map-pin.webp" width="22" height="22" alt="">Open in Maps</span>'}
        </a>` : icon("map")}</div>` };
}

const footer = `<footer id="event-footer" class="event-footer glass">
        <img class="footer-logo" src="/awnbeat-logo-mark.png" alt="" width="168" height="168">
        <p class="footer-brand-name">Awnbeat</p>
        <nav aria-label="Footer links">
          <a href="/dashboard/">My dashboard</a>
          <a href="/terms/">Terms</a>
          <a href="/privacy/">Privacy</a>
          <a href="${APP_STORE_URL}">Download on iOS</a>
        </nav>
      </footer>`;

const header = `<header class="event-header"><a class="detail-home" href="/"><img src="/awnbeat-logo-mark.png" alt="">Awnbeat</a>
      <button type="button" class="account-button glass" id="account-button" aria-haspopup="dialog">Sign in</button>
    </header>`;

function actions(appAttrs, kind = "event") {
  return `<div class="actions">
        ${kind === "event" ? "" : `<button class="action interest" type="button" aria-label="Save ${kind}" aria-pressed="false">${icon("bookmark")}</button>`}
        <button class="action" id="share" aria-label="Share ${kind}">${icon("share")}</button>
        <details class="more"><summary class="action" aria-label="More ${kind} options">${icon("more")}</summary>
          <div class="menu"><button id="copy">Copy web link</button><a ${appAttrs}>Open in Awnbeat</a></div></details>
      </div>`;
}

function authDialog(appAttrs = "", kind = "event") {
  const auth = browserAuthConfig();
  return `<dialog class="auth-dialog" id="auth-dialog" aria-labelledby="auth-title" data-url="${html(auth.url)}" data-key="${html(auth.key)}">
      <button class="auth-close" type="button" aria-label="Close sign-in dialog">×</button>
      <h2 id="auth-title">Sign in</h2>
      <div id="auth-options">
        <button class="auth-option auth-provider apple-option" type="button" data-provider="apple">
          <picture>
            <source media="(prefers-color-scheme: dark)" srcset="/assets/event-detail/auth/apple-logo-on-white.png">
            <img src="/assets/event-detail/auth/apple-logo-on-black.png" alt="" width="46" height="46">
          </picture>
          Sign in with Apple
        </button>
        <button class="auth-option auth-provider google-option" type="button" data-provider="google">
          <img src="/assets/event-detail/auth/google-g.png" alt="" width="20" height="20">
          Sign in with Google
        </button>
        <button class="auth-option" type="button" id="email-option">Sign in with email</button>
        <button class="auth-primary" type="button" id="sign-up-link">Create account</button>
      </div>
      <form id="auth-email" method="post" hidden>
        <label>Email<input name="email" type="email" autocomplete="email" required></label>
        <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
        <button class="auth-primary" type="submit">Sign in</button>
        <button class="auth-link" type="button" id="auth-back">Back to sign in</button>
      </form>
      <form id="auth-profile" method="post" hidden>
        <label>Display name<input name="displayName" type="text" autocomplete="nickname" maxlength="50" required></label>
        <fieldset id="signup-credentials">
          <label>Email<input name="email" type="email" autocomplete="email" required></label>
          <label>Password<input name="password" type="password" autocomplete="new-password" minlength="8" required></label>
        </fieldset>
        <button class="auth-primary" type="submit">Create account</button>
        <button class="auth-link" type="button" id="profile-back">Sign in with email</button>
      </form>
      <form id="auth-handle" method="post" hidden>
        <p>Friends can search for your handle and see it on your profile. Your handle is locked once you confirm it.</p>
        <label>Handle<input name="handle" type="text" placeholder="@username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="25" aria-describedby="auth-handle-help" required></label>
        <p id="auth-handle-help"><small>Use 3–24 letters, numbers, or underscores, starting with a letter or number.</small></p>
        <button class="auth-primary" type="submit">Confirm handle</button>
        <button class="auth-link" type="button" id="handle-sign-out">Sign out</button>
      </form>
      <div id="auth-account" hidden>
        <p id="auth-identity"></p>
        ${appAttrs ? `<a class="auth-primary" id="continue-join" ${appAttrs}>Continue to ${kind} in Awnbeat</a><a class="auth-link" href="/dashboard/">My dashboard</a>` : ""}
        <button class="auth-link" type="button" id="sign-out">Sign out</button>
      </div>
      <p id="auth-message" role="status"></p>
    </dialog>`;
}

function dialogs(appAttrs, webLink, kind = "event") {
  return `${authDialog(appAttrs, kind)}
    <dialog id="share-dialog"><form method="dialog"><h2>Share ${kind}</h2><input aria-label="${kind} web link" readonly value="${html(webLink)}"><button>Done</button></form></dialog>
    <dialog id="viewer" aria-label="Event photo"><button aria-label="Close photo">×</button><img alt="Full-size event photo"></dialog>
    <p id="notice" role="status"></p>`;
}
function documentHtml(event, host, canonicalUrl, renderPage, kind = "event") {
  const photos = event ? [...new Set([event.image_url, ...(event.additional_image_urls || [])].map(webUrl).filter(Boolean))] : [];
  const title = event?.title || (event ? `Awnbeat ${kind}` : `${kind[0].toUpperCase() + kind.slice(1)} unavailable`);
  const description = event?.short_description || event?.description || (host.name ? `${title}, hosted by ${host.name} on Awnbeat.` : title);
  const inviteId = !event && kind === "event" && /^https:\/\/awnbeat\.com\/events\/([\w-]{1,160})$/.exec(canonicalUrl)?.[1];
  const dashboardInvite = inviteId ? `<p><a href="/dashboard/?join=${encodeURIComponent(inviteId)}">Check this invitation in your dashboard</a></p>` : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${html(title)} | Awnbeat</title><meta name="description" content="${html(description)}">
<meta name="robots" content="${event ? "index, follow" : "noindex, follow"}"><link rel="canonical" href="${html(canonicalUrl)}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Awnbeat"><meta property="og:title" content="${html(title)}">
<meta property="og:url" content="${html(canonicalUrl)}"><meta property="og:description" content="${html(description)}">
${photos[0] ? `<meta property="og:image" content="${html(photos[0])}">` : ""}
<link rel="stylesheet" href="/assets/typography.css">
<link rel="stylesheet" href="/assets/event-detail/event.css">
${event && kind !== "event" ? '<link rel="stylesheet" href="/assets/event-detail/competition.css">' : ""}
${event && kind === "group" ? '<script defer src="/assets/event-detail/competition.js"></script>' : ""}
<link rel="stylesheet" href="/assets/event-detail/web.css">
${event ? '<script defer src="/assets/vendor/supabase-2.120.0/supabase.js"></script><script type="module" src="/assets/event-detail/participate.js"></script><script defer src="/assets/event-detail/auth.js"></script><script defer src="/assets/event-detail/event.js"></script>' : ""}
</head>
<body class="awn-atmosphere" data-record="${html(event?.id)}" data-kind="${kind}">
<div class="atmosphere-field" aria-hidden="true"></div>
${event ? renderPage(photos) : `<main class="unavailable"><h1>${html(title)}</h1><p>This ${kind} could not be opened.</p>${dashboardInvite}<a href="/">Visit Awnbeat</a></main>`}
${posthogSnippet(event ? { pageviewProperties: { [`${kind}_id`]: event.id }, onLoadEvents: [{ event: `${kind}_page_viewed`, properties: { [`${kind}_id`]: event.id } }] } : {})}
</body></html>`;
}

export { SITE_ORIGIN, APP_STORE_URL, html, webUrl, priceLabel, dateLabels, calendarFile, icon, media, customSections, locationMap, actions, authDialog, dialogs, header, footer, documentHtml, externalListingPage, listingAttribution, visitLink, eventControls };
