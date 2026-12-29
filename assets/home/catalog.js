export const metros = {
  DFW: "Dallas|Fort Worth|Arlington|Plano|Frisco|Irving|Richardson|McKinney|Garland|Denton|Addison|Carrollton|Grapevine|Allen|Grand Prairie|Lewisville|Flower Mound|Mesquite|Southlake|Coppell|Euless|The Colony|Farmers Branch|Bedford|Mansfield|Rockwall|Prosper|Wylie|Keller|Rowlett|Hurst|Cedar Hill|Burleson|DeSoto|Duncanville|Benbrook|Midlothian|Lake Dallas|Highland Park|University Park|North Richland Hills|DFW|Dallas-Fort Worth",
  Austin: "Austin|Round Rock|Pflugerville|Cedar Park|Georgetown|Kyle|Buda|Leander|Bee Cave",
  Houston: "Houston|Katy|Sugar Land|Pasadena|The Woodlands|Pearland|Spring|Cypress|Humble|League City",
  "San Antonio": "San Antonio|New Braunfels|Boerne|Schertz|Universal City|Converse|Helotes",
};
export const kinds = ["Events", "Leagues", "Tournaments", "Groups", "Locations"];
// ActivityInterest.allCases, in the same order as the app.
export const sports = [
  "Basketball",
  "Volleyball",
  "Tennis",
  "Pickleball",
  "Paddle Ball",
  "Running",
  "Walking",
  "Hiking",
  "Climbing",
  "Cycling",
  "Soccer",
  "Kickball",
  "Baseball",
  "Softball",
  "Cricket",
  "Golf",
  "Ultimate Frisbee",
  "Flag Football",
  "Lacrosse",
  "Hockey",
];
const aliases = {
  "Paddle Ball": /paddle ?ball|padel/i,
  "Flag Football": /football/i,
  "Ultimate Frisbee": /frisbee|ultimate/i,
  Hiking: /hike|hiking/i,
  Walking: /walk/i,
  Running: /\brun(s|ning)?\b|5k|jog/i,
  Fitness: /gym|fitness|workout|strength|pilates/i,
  Cycling: /bik|cycl/i,
};
export function normalize(row, kind) {
  const title = row.name || row.title;
  const highlights = [
    ...(row.event_highlights?.map((h) => h.highlights?.name) || []),
    ...(row.event_categories?.map((c) => c.categories?.name) || []),
    ...(row.highlights || []),
  ].filter(Boolean);
  const words = [
    row.sport,
    row.category?.slug || row.category,
    highlights,
    row.image_url?.startsWith("asset:") ? row.image_url.slice(6) : "",
    row.type,
    row.tags,
    title,
    row.amenities,
    JSON.stringify(row.areas),
  ]
    .join(" ")
    .replace(/[_-]+/g, " ");
  const activities = [...sports, "Yoga", "Calisthenics", "Weightlifting", "Dance", "Fitness"].filter((s) =>
    (aliases[s] || new RegExp(s, "i")).test(words),
  );
  const path = {
    Events: "web/events",
    Tournaments: "web/tournaments",
    Leagues: "web/leagues",
    Groups: "groups",
  }[kind];
  const licensed = ["original", "licensed"].includes(row.display_photo?.rights) ? row.display_photo.url : null;
  const image = [licensed, row.cover_photo_url, row.image_url, row.photo_url].find((url) =>
    /^https:\/\//i.test(url),
  );
  return {
    ...row,
    highlights,
    kind,
    title,
    activities,
    image,
    host: row.host_group?.name || row.creator?.name || row.host,
    href: path && "/" + path + "/" + encodeURIComponent(row.id),
  };
}
export function mix(lists) {
  const result = [];
  const max = Math.max(...lists.map((list) => list.length));
  for (let i = 0; i < max; i++) for (const list of lists) if (list[i]) result.push(list[i]);
  return result;
}
async function pages(query) {
  const results = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await query().range(offset, offset + 499);
    if (error) throw error;
    results.push(...data);
    if (data.length < 500) return results;
  }
}
// Some environments predate the optional display columns. Keep the underlying
// listings available when PostgREST reports a missing column or relationship.
async function withMetadata(query) {
  try {
    return await pages(() => query(true));
  } catch (error) {
    if (!["42703", "PGRST200", "PGRST204"].includes(error?.code)) throw error;
    return pages(() => query(false));
  }
}
export const eventColumns =
  "id,title,start_time,city,location_name,address,price_cents,capacity,attendee_count,image_url,event_type,description,category:categories!events_category_id_fkey(slug)";
export const eventExtras =
  ",group_id,is_free,shows_as_game,event_categories(categories(name)),background_theme,pay_what_you_can,creator:users!events_creator_id_fkey(name),event_highlights(highlights(name))";
const listingColumns = ",listing_source,external_listing_attribution";

function metroFilter(city) {
  return metros[city].split("|").map(name => "city.ilike." + name + "*").join(",");
}

function groupKind(group, season) {
  return season || group.type === "league" || group.category === "league" || group.tags?.includes("league")
    ? "Leagues"
    : "Groups";
}

export async function loadFeatured(client, city, now = new Date()) {
  const area = metroFilter(city);
  const date = now.toISOString();
  const event = () => client.from("events")
    .select("id,title,city,event_type,start_time")
    .eq("visibility", "public").eq("status", "published").or(area);
  const upcoming = query => query.is("completed_at", null).gte("start_time", date)
    .order("start_time").order("id").limit(1);
  const regular = () => event().or("event_type.is.null,event_type.neq.tournament");
  const eventCard = async () => {
    const next = await upcoming(regular());
    if (next.error || next.data.length) return next;
    const cutoff = new Date(+now - 30 * 86400000).toISOString();
    return regular().not("public_link_slug", "is", null)
      .gte("end_time", cutoff).lt("end_time", date).order("end_time", { ascending: false }).order("id").limit(1);
  };
  const [events, tournaments, groups, locations] = await Promise.allSettled([
    eventCard(),
    upcoming(event().eq("event_type", "tournament")),
    pages(() => client.from("groups").select("id,name,city,type,category,tags")
      .eq("visibility", "public").or(area).order("members_count", { ascending: false }).order("id")),
    client.from("play_locations").select("id,name,city").or(area).order("name").order("id").limit(1),
  ]);
  const found = result => result.value?.data?.[0];
  const rows = groups.value || [];
  const featured = [
    [found(events), "Events"],
    [rows.find(group => groupKind(group) === "Leagues"), "Leagues"],
    [found(tournaments), "Tournaments"],
    [found(locations), "Locations"],
    [rows.find(group => groupKind(group) === "Groups"), "Groups"],
  ];
  return {
    items: featured.filter(([row]) => row).map(([row, kind]) => ({
      ...normalize(row, kind),
      past: kind === "Events" && Date.parse(row.start_time) < now,
    })),
    incomplete: [events, tournaments, groups, locations].some(result => result.status === "rejected" || result.value?.error),
  };
}

export function guestListings(items) {
  return items.map(item => item.href ? { ...item, href: null } : item);
}

export async function schedule(client) {
  const rows = await withMetadata((full) =>
    client
      .rpc("get_my_profile_events", { p_history: false })
      .select(full ? eventColumns + eventExtras + listingColumns : eventColumns.split(",category:")[0])
      .order("start_time")
      .order("id"),
  );
  return rows.map((row) => normalize(row, row.event_type === "tournament" ? "Tournaments" : "Events"));
}

export async function profileGroups(client, userId) {
  const memberships = await pages(() => client.from("group_memberships").select("group_id")
    .eq("user_id", userId).eq("status", "active").order("group_id"));
  const ids = [...new Set(memberships.map(row => row.group_id))];
  const groups = [];
  for (let offset = 0; offset < ids.length; offset += 100) {
    groups.push(...await pages(() => client.from("groups")
      .select("id,name,city,type,category,tags,photo_url,cover_photo_url")
      .in("id", ids.slice(offset, offset + 100)).order("id")));
  }
  return groups.map(group => normalize(group, groupKind(group)));
}

export async function load(client, city) {
  const cities = metros[city].split("|");
  const area = metroFilter(city);
  const now = new Date().toISOString();
  const [events, groups, locations, leagues, venueInfo] = await Promise.allSettled([
    withMetadata((full) =>
      client
        .from("events")
        .select(eventColumns + ",creator_id" + (full ? eventExtras + listingColumns : ""))
        .eq("visibility", "public")
        .eq("status", "published")
        .is("completed_at", null)
        .gte("start_time", now)
        .or(area + "," + cities.map((c) => "and(city.is.null,location_name.ilike.*" + c + "*)").join(","))
        .order("start_time")
        .order("id"),
    ),
    withMetadata((full) =>
      client
        .from("groups")
        .select("id,owner_id,name,description,bio,city,type,tags,category,photo_url,cover_photo_url,members_count" + (full ? listingColumns : ""))
        .eq("visibility", "public")
        .or(area)
        .order("members_count", { ascending: false })
        .order("id"),
    ),
    pages(() =>
      client
        .from("play_locations")
        .select(
          "id,name,city,address,description,photo_url,latitude,longitude,type,amenities,areas,is_indoor,has_lighting,is_free,requires_reservation",
        )
        .or(area)
        .order("name")
        .order("id"),
    ),
    withMetadata((full) =>
      client
        .from("leagues")
        .select("group_id,sport,season_starts_at,status" + (full ? ",season_ends_at" : ""))
        .eq("is_current_season", true)
        .order("group_id"),
    ),
    pages(() =>
      client
        .from("locations")
        .select(
          "id,display_photo:metadata->displayPhoto,opening_time:metadata->>openingTime,closing_time:metadata->>closingTime",
        )
        .or(area)
        .order("id"),
    ),
  ]);
  const details = new Map((venueInfo.value || []).map((row) => [row.id, row]));
  const hosts = new Map((groups.value || []).map((row) => [row.id, row]));
  const seasons = new Map((leagues.value || []).map((l) => [l.group_id, l]));
  const data = [
    ...(events.value || []).map((e) =>
      normalize(
        { ...e, host_group: hosts.get(e.group_id) },
        e.event_type === "tournament" ? "Tournaments" : "Events",
      ),
    ),
    ...(groups.value || []).map((g) => {
      const season = seasons.get(g.id);
      return normalize({ ...g, ...season }, groupKind(g, season));
    }),
    ...(locations.value || []).map((l) => normalize({ ...l, ...details.get(l.id) }, "Locations")),
  ];
  const errors = [events, groups, locations, leagues].flatMap((r, i) =>
    r.status === "rejected" ? ["events", "groups", "locations", "seasons"][i] : [],
  );
  return {
    items: mix(
      ["Events", "Locations", "Leagues", "Groups", "Tournaments"].map((k) =>
        data.filter((item) => item.kind === k),
      ),
    ),
    errors,
  };
}

// Event and league saves are also the app's HomeScheduleSnapshot references.
export const savedTables = {
  Events: ["likes", "target_id", "event"],
  Tournaments: ["likes", "target_id", "event"],
  Locations: ["saved_location_refs", "location_id"],
  Groups: ["group_follows", "group_id"],
  Leagues: ["likes", "target_id", "league"],
};
export async function savedIds(client, id) {
  const ids = await Promise.all(
    ["Events", "Locations", "Groups", "Leagues"].map(async (kind) => {
      const [table, field, target] = savedTables[kind];
      const rows = await pages(() => {
        const query = client.from(table).select(field).eq("user_id", id).order(field);
        return target ? query.eq("target_type", target) : query;
      });
      return rows.map((row) => row[field]);
    }),
  );
  return new Set(ids.flat());
}

export async function involvementIds(client, id) {
  const sources = await Promise.allSettled([
    pages(() => client.from("event_hosts").select("event_id").eq("user_id", id).order("event_id")),
    pages(() => client.from("group_memberships").select("group_id").eq("user_id", id).eq("status", "active").order("group_id")),
    pages(() => client.from("league_roster_members").select("league:leagues!inner(group_id)")
      .eq("user_id", id).eq("status", "confirmed").eq("is_one_game_sub", false)
      .eq("league.is_current_season", true).neq("league.status", "cancelled").order("id")),
    pages(() => client.from("paid_location_bookings").select("location_id").eq("customer_id", id)
      .in("status", ["deposit_paid", "confirmed"]).gte("ends_at", new Date().toISOString()).order("id")),
  ]);
  return new Set(sources.flatMap(({ value = [] }) =>
    value.map(row => row.event_id || row.group_id || row.league?.group_id || row.location_id).filter(Boolean),
  ));
}
