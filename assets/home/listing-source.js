export function sourceURL(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || /\s/.test(text)) return null;
  try {
    const url = new URL(/^[\w.-]+\.[a-z]+(?:[/?#]|$)/i.test(text) ? "https://" + text : text);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url : null;
  } catch { return null; }
}

export const sourceDomain = url => url.hostname.toLowerCase().replace(/^www\./, "");
const platforms = {
  "instagram.com": "Instagram", "facebook.com": "Facebook", "meetup.com": "Meetup",
  "eventbrite.com": "Eventbrite", "strava.com": "Strava", "tiktok.com": "TikTok"
};
const onDomain = (host, domain) => host === domain || host.endsWith("." + domain);

export function listingOriginal(record) {
  const attribution = record.external_listing_attribution || {};
  const links = Array.isArray(record.links) ? record.links : [];
  const url = [attribution.original_url, record.event_link, ...links].map(sourceURL).find(Boolean);
  if (!url) return null;
  const domain = sourceDomain(url);
  const platform = Object.entries(platforms).find(([host]) => onDomain(domain, host))?.[1];
  const name = typeof attribution.original_name === "string" && attribution.original_name.trim();
  return { url, name: name || platform || domain };
}

export function listingMediaCredit(record, image, isCover = true) {
  if (record.listing_source !== "external" || !image) return null;
  const credit = isCover && sourceURL(record.external_listing_attribution?.media_source_url);
  if (credit) return credit;
  const url = /^https?:\/\//i.test(image) ? sourceURL(image) : null;
  if (!url) return null;
  const domain = sourceDomain(url);
  return onDomain(domain, "awnbeat.com") || onDomain(domain, "supabase.co") ? null : url;
}
