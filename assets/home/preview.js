// Guests use buttons for sign-in, so a card never exposes a live or local detail link.
export function guestListings(items, metro) {
  const withoutLink = (item) => item.href ? { ...item, href: null } : item;
  const examples = items.some((item) => item.kind !== "Locations")
    ? []
    : samples(metro).filter((item) => item.kind !== "Locations").slice(0, 5).map(withoutLink);
  return { items: items.map(withoutLink), examples };
}

// Illustrations for empty guest feeds and the local member preview.
export function samples(metro) {
  const city = metro === "DFW" ? "Dallas" : metro;
  const park = {
    Dallas: "Klyde Warren Park",
    Austin: "Zilker Park",
    Houston: "Memorial Park",
    "San Antonio": "Brackenridge Park",
  }[city];
  // Sample venue coordinates, used only by the local preview.
  const points = {
    DFW: { 1: [32.7894, -96.8016], 6: [32.7928, -96.7803], 12: [32.7747, -96.7938], 16: [32.804, -96.8137] },
    Austin: { 1: [30.267, -97.772], 6: [30.283, -97.751], 12: [30.257, -97.735] },
    Houston: { 1: [29.765, -95.441], 6: [29.748, -95.394], 12: [29.766, -95.37] },
    "San Antonio": { 1: [29.457, -98.473], 6: [29.437, -98.511], 12: [29.43, -98.46] },
  }[metro];
  const rows = [
    [
      "Events",
      "Sunset Sand Volleyball",
      "Volleyball",
      "Bring water and meet us by the sand courts. We’ll sort teams on arrival and rotate every game.",
      "Sand courts",
    ],
    ["Locations", park, "Running", "Outdoor space for a run, walk, or group workout."],
    [
      "Leagues",
      city + " Coed Soccer League",
      "Soccer",
      "Seven a side on Tuesday evenings. Sign up as a free agent or bring your team.",
      "Community fields",
    ],
    [
      "Groups",
      "Sunrise Run Club",
      "Running",
      "Start with a relaxed 5K on Saturday mornings, then stay for coffee. All paces welcome.",
      park,
    ],
    [
      "Tournaments",
      "Pickleball Doubles Open",
      "Pickleball",
      "A doubles tournament for recreational players. Check in 30 minutes before your first game.",
      "Pickleball courts",
    ],
    [
      "Events",
      "Saturday Pickup",
      "Basketball",
      "Join a friendly morning of half-court games. Bring a light and a dark shirt.",
      "Recreation center",
    ],
    ["Locations", city + " Community Courts", "Pickleball", "Outdoor courts with evening lights."],
    [
      "Groups",
      city + " Social Cycling",
      "Cycling",
      "Weekly neighborhood rides at a conversational pace.",
      park,
    ],
    ["Events", "Yoga in the Park", "Yoga", "Bring a mat for an hour of outdoor yoga.", park],
    [
      "Events",
      "Coffee & 5K Fun Run",
      "Running",
      "Start at the park entrance for a social run and coffee.",
      park,
    ],
    ["Events", "Sunrise Trail Hike", "Hiking", "An easy morning hike. Bring a full water bottle.", park],
    ["Events", "Tennis Open Play", "Tennis", "Casual sets with rotating partners.", "Tennis courts"],
    ["Locations", city + " Recreation Center", "Basketball", "Two indoor courts and a walking track."],
    [
      "Events",
      "Friday Open Gym",
      "Volleyball",
      "Bring a team or meet other players on the court.",
      "Recreation center",
    ],
    ["Events", "Community Bike Ride", "Cycling", "A relaxed eight-mile ride along the trail.", park],
    [
      "Events",
      "Soccer Pickup",
      "Soccer",
      "Play five a side and switch teams after each game.",
      "Community fields",
    ],
  ];
  if (metro === "DFW") rows.push(["Locations", "Reverchon Park", "Tennis", "Outdoor courts in Dallas."]);
  return rows.map(([kind, title, sport, description, venue], i) => {
    const id = "sample-" + metro.replace(" ", "") + "-" + i;
    const days = [1, 0, 3, 0, 4, 2, 0, 0, 6, 3, 8, 5, 0, 10, 12, 9];
    const time = new Date(Date.now() + days[i] * 86400000);
    time.setHours(i === 0 ? 18 : 9, 0, 0, 0);
    return {
      id,
      city,
      title,
      kind,
      description,
      activities: i === 1 ? ["Running", "Walking", "Hiking"] : i === 6 ? ["Pickleball", "Tennis"] : [sport],
      host: "Jordan Lee",
      listing_source: i === 11 ? "external" : "awnbeat",
      latitude: points[i]?.[0],
      longitude: points[i]?.[1],
      is_indoor: i === 12,
      opening_time: i === 12 ? "8 AM" : "6 AM",
      closing_time: "10 PM",
      season_starts_at: kind === "Leagues" ? time.toISOString() : null,
      season_ends_at: kind === "Leagues" ? new Date(+time + 60 * 86400000).toISOString() : null,
      is_free: true,
      event_type: i === 0 ? "game" : undefined,
      location_name: venue,
      members_count: 86,
      attendee_count: 12,
      capacity: 20,
      start_time: ["Events", "Tournaments", "Leagues"].includes(kind) ? time.toISOString() : null,
      image:
        i === 16
          ? "/assets/home/reverchon.jpg"
          : i === 5
            ? "/assets/home/pickup.jpg"
            : i < 5 && i !== 1
              ? "/assets/home/" + kind.toLowerCase() + ".jpg"
              : null,
      href: kind !== "Locations" ? "/sample/" + id : null,
    };
  });
}
export function toggle(key, id) {
  const items = new Set(JSON.parse(localStorage.getItem(key) || "[]"));
  if (items.has(id)) items.delete(id);
  else items.add(id);
  localStorage.setItem(key, JSON.stringify([...items]));
  return items.has(id);
}
