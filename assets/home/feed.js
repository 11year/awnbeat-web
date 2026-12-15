// Mirrors HomeRecreationSection. An event can belong to several carousels.
const terms = {
  "Drop-In": /\b(pickup|pick up|drop in|open play|open gym)\b/,
  "Social & Community Events":
    /\b(social|meet ?up|mixer|open house|game night|fun run|field day|community event|community cleanup|potluck)\b/,
  Classes: /\b(class(es)?|clinics?|coaching|lessons?|workshops?|yoga|pilates|boot ?camp|tai chi|zumba)\b/,
  "Outdoor Adventures":
    /\b(hikes?|hiking|trail walk|trail ride|mountain biking|bike ride|kayak(ing)?|paddleboard(ing)?|paddling|camping|outdoor adventure)\b/,
};
export function sections(items, now = new Date()) {
  const end = new Date(now);
  end.setDate(end.getDate() + 7);
  const sorted = items
    .filter((i) => ["Events", "Tournaments"].includes(i.kind) && Date.parse(i.start_time) >= now)
    .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time));
  const rows = {
    "This Week": sorted.filter(
      (i) => Date.parse(i.start_time) < end && !(i.capacity > 0 && i.attendee_count >= i.capacity),
    ),
    "Drop-In": [],
    "Social & Community Events": [],
    Leagues: items
      .filter((i) => i.kind === "Leagues")
      .sort((a, b) => Date.parse(a.season_starts_at) - Date.parse(b.season_starts_at)),
    Communities: items.filter((i) => i.kind === "Groups"),
    Tournaments: sorted.filter((i) => i.kind === "Tournaments"),
    Classes: [],
    "Outdoor Adventures": [],
  };
  for (const item of sorted) {
    if (item.kind !== "Events") continue;
    const text = [item.title, item.highlights, item.category?.slug, ...item.activities]
      .join(" ")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ");
    for (const [name, pattern] of Object.entries(terms)) {
      const game = item.shows_as_game ?? item.event_type === "game";
      if (
        name === "Drop-In"
          ? game || pattern.test(text)
          : (!item.event_type || item.event_type === "standard") && pattern.test(text)
      )
        rows[name].push(item);
    }
  }
  // Keep other listings reachable, including unclassified events beyond this week.
  const covered = new Set(Object.values(rows).flat());
  rows["More Events"] = sorted.filter((i) => !covered.has(i));
  const locations = items.filter((i) => i.kind === "Locations");
  rows.Indoor = locations.filter((i) => i.is_indoor === true);
  rows.Outdoor = locations.filter((i) => i.is_indoor === false);
  rows.Locations = locations.filter((i) => i.is_indoor == null);
  return Object.entries(rows).filter(([, entries]) => entries.length);
}

export function matches(item, activity, query) {
  return (
    (!activity || item.activities.includes(activity)) &&
    [item.title, item.host, item.city, item.location_name, item.address, item.kind, ...item.activities]
      .join(" ")
      .toLowerCase()
      .includes(query.toLowerCase().trim())
  );
}

export function weekSchedule(items, saved, joined, now = new Date()) {
  const end = new Date(now);
  end.setDate(end.getDate() + 7);
  const time = (i) => Date.parse(i.season_starts_at || i.start_time);
  const entries = new Map(joined.map((item) => [item.id, item]));
  for (const item of items) if (saved.has(item.id) || entries.has(item.id)) entries.set(item.id, item);
  return [...entries.values()]
    .filter((i) => ["Events", "Tournaments", "Leagues"].includes(i.kind) && time(i) >= now && time(i) < end)
    .sort((a, b) => time(a) - time(b));
}
