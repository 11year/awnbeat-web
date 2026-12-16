const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://fbdlbirgrrikprhqvclz.supabase.co";

const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZiZGxiaXJncnJpa3ByaHF2Y2x6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEwMTk4NzQsImV4cCI6MjA5NjU5NTg3NH0.lgSzIGS928b5NS_FKCfFVOw12Du1RCQqr53JGxKUDHI";

const EVENT_COLUMNS = [
  "id",
  "creator_id",
  "title",
  "description",
  "image_url",
  "start_time",
  "end_time",
  "timezone",
  "address",
  "city",
  "state",
  "is_free",
  "price_cents",
  "currency",
  "capacity",
  "attendee_count",
  "visibility",
  "status",
  "event_type",
  "public_link_url",
  "public_link_slug"
].join(",");

function supabaseHeaders(extra = {}) {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    ...extra
  };
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || "");
}

const DETAIL_COLUMNS = [
  EVENT_COLUMNS, "short_description", "location_name", "latitude", "longitude",
  "group_id", "background_theme", "additional_image_urls", "event_link",
  "custom_sections", "pay_what_you_can", "is_recurring", "recurrence_rule",
  "recurrence_weekdays", "recurrence_month_day", "completed_at",
  "category:categories!events_category_id_fkey(slug)"
].join(",");

async function readListingDetail(columns, read) {
  for (const fields of [",listing_source,external_listing_attribution", ",listing_source", ""]) {
    try {
      return await read(columns + fields);
    } catch (error) {
      if (!fields || error.code !== "42703" || !/\b(listing_source|external_listing_attribution)\b/.test(error.message)) throw error;
    }
  }
}

async function fetchPublicEvent(eventId, { detail = false } = {}) {
  const trimmedEventId = String(eventId || "").trim();

  if (!trimmedEventId) return null;

  const params = new URLSearchParams({
    select: detail ? DETAIL_COLUMNS : EVENT_COLUMNS,
    visibility: "eq.public",
    status: "eq.published",
    limit: "1"
  });

  if (isUuid(trimmedEventId)) {
    params.set("id", `eq.${trimmedEventId}`);
  } else {
    params.set("public_link_slug", `eq.${trimmedEventId}`);
  }

  const read = async (columns) => {
    params.set("select", columns);
    const response = await fetch(`${SUPABASE_URL}/rest/v1/events?${params.toString()}`, {
      headers: supabaseHeaders({ Accept: "application/json" })
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw Object.assign(new Error(error.message || `Event lookup failed with ${response.status}`), { code: error.code });
    }
    return response.json();
  };
  const rows = detail ? await readListingDetail(DETAIL_COLUMNS, read) : await read(EVENT_COLUMNS);
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function fetchUpcomingPublicEventsForSitemap() {
  const params = new URLSearchParams({
    select: "id,start_time",
    visibility: "eq.public",
    status: "eq.published",
    start_time: `gte.${new Date().toISOString()}`,
    order: "start_time.asc",
    limit: "1000"
  });

  const response = await fetch(`${SUPABASE_URL}/rest/v1/events?${params.toString()}`, {
    headers: supabaseHeaders({ Accept: "application/json" })
  });

  if (!response.ok) {
    throw new Error(`Event sitemap lookup failed with ${response.status}`);
  }

  const rows = await response.json();
  return Array.isArray(rows) ? rows : [];
}

async function publicRows(table, filters) {
  const params = new URLSearchParams(filters);
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, { headers: supabaseHeaders() });
  if (!response.ok) return [];
  return response.json();
}

function fetchGuestPreview(id) {
  return publicRows("event_rsvps", {
    select: "user:users!event_rsvps_user_id_fkey(name,photo_url)",
    event_id: `eq.${id}`, status: "eq.going", order: "created_at.asc", limit: "3"
  });
}

async function fetchHost(userId, groupId) {
  if (isUuid(groupId)) {
    const params = new URLSearchParams({ select: "name,photo_url", id: `eq.${groupId}`, limit: "1" });
    const response = await fetch(`${SUPABASE_URL}/rest/v1/groups?${params}`, { headers: supabaseHeaders() });
    const group = response.ok && (await response.json())[0];
    if (group?.name) return { name: group.name, photoUrl: group.photo_url, path: `/groups/${groupId}` };
  }
  const trimmedUserId = String(userId || "").trim();
  if (!trimmedUserId) return { name: "", photoUrl: "" };

  const params = new URLSearchParams({
    select: "name,username,photo_url",
    id: `eq.${trimmedUserId}`,
    limit: "1"
  });

  const response = await fetch(`${SUPABASE_URL}/rest/v1/users?${params.toString()}`, {
    headers: supabaseHeaders({ Accept: "application/json" })
  });

  if (!response.ok) return { name: "", photoUrl: "" };

  const rows = await response.json();
  const user = Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
  const name = String(user?.name || "").replace(/\s+/g, " ").trim();
  const username = String(user?.username || "").replace(/\s+/g, " ").trim();
  const photoUrl = String(user?.photo_url || "").trim();
  return { name: name || username, photoUrl, path: user && isUuid(userId) ? `/profile/${userId}` : "" };
}

// Only publish keys explicitly intended for untrusted browser clients.
function browserAuthConfig() {
  let key = "";
  if (SUPABASE_ANON_KEY.startsWith("sb_publishable_")) {
    key = SUPABASE_ANON_KEY;
  } else {
    try {
      const claims = JSON.parse(Buffer.from(SUPABASE_ANON_KEY.split(".")[1], "base64url"));
      if (claims.role === "anon") key = SUPABASE_ANON_KEY;
    } catch { /* A misconfigured key must stay on the server. */ }
  }
  return { url: SUPABASE_URL, key };
}

module.exports = {
  browserAuthConfig,
  fetchPublicEvent,
  fetchHost,
  fetchGuestPreview,
  fetchUpcomingPublicEventsForSitemap,
  readListingDetail,
  isUuid
};
