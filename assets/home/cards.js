// Shared by home, profile schedules and community event previews.
import { escape as esc } from "./escape.js";
import { listingMediaCredit, sourceDomain } from "./listing-source.js";
// The artwork under a missing photo stays visible, including for expired signed URLs.
if (typeof document !== "undefined")
  document.addEventListener(
    "error",
    (event) => {
      if (event.target instanceof HTMLImageElement && event.target.classList.contains("preview-photo"))
        event.target.remove();
    },
    true,
  );
const stickers = new Set(
  "baseball basketball calisthenics climbing cricket cycling dance flag-football hiking hockey kickball lacrosse paddle-ball pickleball running soccer softball tennis volleyball walking weightlifting yoga".split(
    " ",
  ),
);
const day = (date, options) =>
  date && Number.isFinite(Date.parse(date)) ? new Date(date).toLocaleString("en-US", options) : "";
function media(item) {
  const slug = item.activities[0]?.toLowerCase().replaceAll(" ", "-");
  const url = /^(https:\/\/|\/assets\/)/i.test(item.image) ? item.image : "";
  const sticker = stickers.has(slug)
    ? `<img class="activity-art" alt="" loading="lazy" src="/assets/event-detail/activities/${slug}.webp">`
    : "";
  const credit = listingMediaCredit(item, url);
  const domain = credit ? esc(sourceDomain(credit)) : "";
  return `<span class="preview-media">${sticker || '<img class="activity-art" alt="" src="/awnbeat-logo-mark.png">'}${url ? `<img class="preview-photo" src="${esc(url)}" alt="" loading="lazy">` : ""}${domain ? `<span class="preview-media-credit" aria-label="Media source, ${domain}">${domain}</span>` : ""}</span>`;
}
const line = (value, cls = "") => (value ? `<span class="${cls}">${esc(value)}</span>` : "");
export function isNative(item) {
  return item.kind !== "Locations" && item.listing_source !== "external";
}
const themes = new Set([
  "blue",
  "green",
  "purple",
  "pink",
  "red",
  "black",
  "darkRed",
  "yellow",
  "gold",
  "brown",
  "teal",
  "gray",
]);
export function previewCard(item, { action = "", role = "" } = {}) {
  const source = isNative(item) ? "glass-ring" : "";
  const theme = source && themes.has(item.background_theme) ? item.background_theme : "default";
  const city = item.city?.split(",")[0] || "City pending";
  const title = line(item.title, "preview-name");
  const activity = item.activities[0];
  let layout, content;
  if (item.kind === "Locations") {
    layout = "venue";
    const hours =
      item.opening_time && item.closing_time
        ? item.opening_time + " – " + item.closing_time
        : "Hours unavailable";
    content =
      media(item) +
      `<span class="preview-info">${title}${line(item.activities.slice(0, 3).join(" · ") || item.type?.replaceAll("_", " "), "preview-by")}
   <span class="preview-glass">${line(hours)}${line(city)}</span></span>`;
  } else if (item.kind === "Groups" || item.kind === "Leagues") {
    layout = "community";
    const numeric = { month: "2-digit", day: "2-digit", year: "2-digit" };
    const dates = [day(item.season_starts_at || item.start_time, numeric), day(item.season_ends_at, numeric)]
      .filter(Boolean)
      .join(" – ");
    const league = item.kind === "Leagues";
    content =
      media(item) +
      `<span class="preview-info">${title}${line(league && dates ? dates : activity, league ? "preview-date" : "")}${line(city)}</span>`;
  } else {
    layout = "event";
    const date = day(item.start_time, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).replace(" at ", ", ");
    const price = item.pay_what_you_can
      ? "Pay what you can"
      : item.price_cents > 0
        ? "$" + Number((item.price_cents / 100).toFixed(2))
        : item.is_free === false
          ? "Price pending"
          : "Free";
    content = `<span class="preview-top">${media(item)}<span class="preview-glass">${line(activity)}${line(date || "Time pending", "preview-date")}${line(city)}${line(price)}</span></span>
   <span class="preview-info">${title}${line(role || item.host, "preview-by")}</span>`;
  }
  const tag = /^\/(?!\/)/.test(item.href) ? "a" : "button";
  const href = tag === "a" ? `href="${esc(item.href)}"` : 'type="button"';
  return `<article class="preview-card preview-${layout} ${source}" data-color="${theme}"><${tag} class="preview-open" ${href}>${content}</${tag}>${action}</article>`;
}
