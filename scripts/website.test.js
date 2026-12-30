const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const vm = require("node:vm");
const samples = require("./samples");
const competitions = import("../lib/competitions.mjs");

test("preview uses the real public detail layouts without account scripts", async () => {
  for (const [n, text] of [
    [0, ">Join</a>"],
    [2, "League Highlights"],
    [3, "Members"],
    [4, "Tournament Highlights"],
  ]) {
    let html;
    await samples("sample-DFW-" + n, {
      setHeader() {},
      end(s) {
        html = s;
      },
    });
    assert.ok(html.includes(text));
    assert.match(html, /class="atmosphere-field"/);
    assert.ok(html.includes("participate.js"));
    assert.ok(!html.includes("/auth.js"));
    const ids = Array.from(html.matchAll(/\sid="([^"]+)"/g), (m) => m[1]);
    assert.equal(ids.length, new Set(ids).size);
    for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id));
    if ([2, 4].includes(n)) {
      assert.match(html, /class="phone competition competition-overview/);
      assert.match(html, /id="join-event">Join<\/button>/);
      assert.doesNotMatch(html, /competition-tabs|competition\.js|season-picker|<details class="competition-card|id="(?:map|register|teams|bracket|schedule|standings|games)"/);
    }
  }
});

test("event save and planning controls follow the primary action and external CTAs use the organizer's URL", async () => {
  const [{ detailPage }, { groupPage, leaguePage, tournamentPage }] = await Promise.all([
    import("../lib/event.mjs"), competitions,
  ]);
  const event = { id: "event", title: "Open play", start_time: new Date(Date.now() + 86400000).toISOString() };
  const native = detailPage(event, {}, [], []);
  assert.match(native, /href="\/dashboard\/\?join=event"[^>]*>Join<\/a>[\s\S]*class="listing-controls"[\s\S]*>Save<\/span>[\s\S]*>Planned<\/span>/);

  const sourced = { ...event, name: event.title, listing_source: "external", event_link: "https://organizer.example/sign-up" };
  const pages = [
    detailPage(sourced, {}, [], []),
    groupPage(sourced, [], []),
    leaguePage(sourced, [], { group: sourced }),
    tournamentPage(sourced, [], { state: "missing" }),
  ];
  for (const html of pages) {
    assert.match(html, /class="join visit-link" href="https:\/\/organizer\.example\/sign-up"[^>]*>Visit Link<\/a>/);
    assert.doesNotMatch(html, /id="join-event"|dashboard\/\?join=/);
  }
  assert.match(pages[0], /Visit Link<\/a>[\s\S]*class="listing-controls"/);
  assert.match(detailPage({ ...sourced, event_link: "javascript:alert(0)" }, {}, [], []), /class="join visit-link" type="button" disabled/);
});
test("untrusted community text is escaped and non-web links are discarded", async () => {
  const { groupPage } = await competitions;
  const html = groupPage(
    {
      name: "<script>",
      description: "<img src=x>",
      id: "group",
      links: ["javascript:alert(0)", "https://example.org/"],
    },
    [],
    [],
  );
  assert.doesNotMatch(html, /<script>|<img src=x>|javascript:/);
  assert.match(html, /https:\/\/example.org/);
});
test("auth callback only restores known routes and never passes the code in the URL", () => {
  const code = readFileSync(require.resolve("../assets/event-detail/auth-return.js"), "utf8");
  for (const next of [
    "/",
    "/dashboard/?action=host",
    "/web/tournaments/1",
    "/?profile=7e09b51c-7823-4804-a5ea-0fc361bb4e8b",
    "/?explore=1",
    "/?explore=1&city=San+Antonio&venue=7e09b51c-7823-4804-a5ea-0fc361bb4e8b#locations",
    "//other.invalid",
    "/redirect?next=bad",
    "/?explore=1&next=bad",
  ]) {
    let dest;
    vm.runInNewContext(code, {
      URLSearchParams,
      history: { replaceState() {} },
      location: {
        hash: "",
        search: "?code=test&next=" + encodeURIComponent(next),
        replace(s) {
          dest = s;
        },
      },
      sessionStorage: { setItem() {} },
      localStorage: { getItem() {}, removeItem() {} },
    });
    assert.equal(dest, next.includes("bad") || next.startsWith("//") ? "/dashboard/" : next);
  }
});
test("mixed results keep every source and survive one unavailable table", async () => {
  const { load } = await import("../assets/home/catalog.js");
  const areaFilters = [];
  const rows = {
    groups: [
      { id: "league", type: "league", name: "Soccer" },
      { id: "group", name: "Cycling" },
    ],
    events: [
      { id: "event", title: "Saturday Basketball" },
      { id: "cup", title: "Pickleball", event_type: "tournament" },
    ],
    play_locations: [{ id: "park", name: "Park", areas: [{ type: "tennis" }] }],
    leagues: [],
  };
  const client = {
    from(table) {
      return new Proxy(
        {},
        {
          get: (_, key) =>
            function (...args) {
              if (key === "or") areaFilters.push([table, args[0]]);
              if (key === "range")
                return rows[table] ? { data: rows[table].slice(args[0], args[1] + 1) } : { error: true };
              return this;
            },
        },
      );
    },
  };
  const { items, errors } = await load(client, "");
  assert.deepEqual(errors, []);
  assert.deepEqual(areaFilters, []);
  assert.deepEqual(
    items.map((i) => i.kind),
    ["Events", "Locations", "Leagues", "Groups", "Tournaments"],
  );
  assert.deepEqual(items[1].activities, ["Tennis"]);
  assert.equal(items[4].href, "/web/tournaments/cup");
  delete rows.play_locations;
  const partial = await load(client, "Austin");
  assert.deepEqual(partial.errors, ["locations"]);
  assert.equal(partial.items.length, 4);
  assert.deepEqual(areaFilters.map(([table]) => table), ["events", "groups", "play_locations", "locations"]);
  assert.ok(areaFilters.every(([, filter]) => filter.startsWith("city.ilike.Austin*")));
});
test("Explore activities opens discovery without requiring a city", () => {
  const html = readFileSync(require.resolve("../index.html"), "utf8");
  const form = html.match(/<form id="find"[^>]*>[^]*?<\/form>/)[0];
  assert.match(form, /name="explore" value="1"/);
  assert.match(form, /Explore activities/);
  assert.doesNotMatch(form, /name="(?:auth|city)"/);
  assert.doesNotMatch(html, /Dallas|Fort Worth|\bDFW\b/i);
  const cards = html.match(/<ul class="discovery-track"[^>]*>[^]*?<\/ul>/)[0];
  assert.deepEqual([...cards.matchAll(/href="([^"]+)"/g)].map(([, url]) => url), [
    "/?explore=1#discover", "/?explore=1#leagues", "/?explore=1#tournaments",
    "/?explore=1#locations", "/?explore=1#communities",
  ]);
  assert.deepEqual([...cards.matchAll(/class="discovery-category">([^<]+)</g)].map(([, label]) => label), [
    "Events", "Leagues", "Tournaments", "Locations", "Groups",
  ]);
  assert.equal([...cards.matchAll(/class="discovery-title"><\/strong>/g)].length, 5);
  assert.equal([...cards.matchAll(/<li hidden>/g)].length, 5);
  assert.doesNotMatch(cards, /<img|decal/);
  for (const [, key, name] of html.matchAll(/aria-controls="(tour-\w+)" data-tour="(\w+)"/g)) {
    assert.ok(html.includes('id="' + key + '"'));
    const screenshots = html.match(new RegExp('<div class="device-pair" id="screens-' + name + '"[^>]*>[^]*?</div>'))[0];
    const sources = [...screenshots.matchAll(/src="(\/assets\/home\/landing\/screens\/[^"]+\.webp)"/g)];
    assert.ok(sources.length >= 1);
    for (const [, src] of sources) {
      assert.equal(readFileSync(require.resolve(".." + src)).toString("ascii", 8, 12), "WEBP");
    }
  }
});
test("landing cards use public catalog records and label a recent event when there is no upcoming one", async () => {
  const { loadFeatured } = await import("../assets/home/catalog.js");
  const pastEvent = { id: "past", title: "Past listing", start_time: "2026-12-20T15:00:00Z" };
  const nextEvent = { id: "next", title: "Upcoming listing", start_time: "2026-12-30T15:00:00Z" };
  let upcoming = [];
  const client = {
    from(table) {
      const filters = [];
      return new Proxy({}, {
        get(_, key) {
          if (key === "then") return undefined;
          return function (...args) {
            filters.push([key, ...args]);
            if (key !== "limit" && key !== "range") return this;
            assert.ok(!filters.some(([method, field]) => method === "or" && field.includes("city.ilike")));
            const matches = (method, column, value) => filters.some(
              ([operation, field, operand]) => operation === method && field === column && operand === value,
            );
            if (table !== "play_locations") assert.ok(matches("eq", "visibility", "public"));
            if (table === "groups") return { data: [{ id: "club", name: "Listed club" }] };
            if (table === "play_locations") return { data: [{ id: "court", name: "Listed court" }] };
            assert.ok(matches("eq", "status", "published"));
            if (matches("eq", "event_type", "tournament")) return { data: [] };
            if (matches("not", "public_link_slug", "is")) return { data: [pastEvent] };
            return { data: upcoming };
          };
        },
      });
    },
  };
  const now = new Date("2026-12-29T19:00:00Z");
  const result = await loadFeatured(client, now);
  assert.equal(result.incomplete, false);
  assert.deepEqual(result.items.map(({ kind, id }) => [kind, id]), [
    ["Events", "past"], ["Locations", "court"], ["Groups", "club"],
  ]);
  assert.equal(result.items[0].past, true);
  assert.equal(result.items[2].href, "/groups/club");
  upcoming = [nextEvent];
  const { items } = await loadFeatured(client, now);
  assert.equal(items[0].href, "/web/events/next");
  assert.equal(items[0].past, false);
});

test("guest cards prompt for sign-in while displaying the same real listings", async () => {
  const { previewCard } = await import("../assets/home/cards.js");
  const { guestListings, normalize } = await import("../assets/home/catalog.js");
  const venue = normalize({ id: "park", name: "Park" }, "Locations");
  const event = normalize({ id: "game", title: "Pickup basketball" }, "Events");
  const live = guestListings([event, venue]);
  assert.deepEqual(live.map((item) => item.id), ["game", "park"]);
  assert.deepEqual(guestListings([venue]), [venue]);
  assert.deepEqual(guestListings([]), []);
  for (const item of live) {
    const card = previewCard(item);
    assert.match(card, /<button class="preview-open"/);
    assert.doesNotMatch(card, /href=/);
  }
  assert.match(previewCard(event), /href="\/web\/events\/game"/);
});
test("profile dashboard includes the log, but the landing page does not", async () => {
  const dashboard = require("../api/dashboard");
  await dashboard(
    {},
    {
      setHeader() {},
      end(html) {
        assert.match(html, /id="tab-log"/);
        assert.match(html, /name="city"/);
        assert.match(html, /name="cover"/);
        assert.match(html, /name="picture"/);
      },
    },
  );
  assert.doesNotMatch(readFileSync(require.resolve("../index.html"), "utf8"), /Activity log|camera capture/i);
});

test("the Explore profile follows the app's section order without rendering a log", async () => {
  const { profileContent } = await import("../assets/home/profile.js");
  const { normalize } = await import("../assets/home/catalog.js");
  const person = {
    name: "Jordan Lee", bio: "<script>test</script>", followers_count: 8, following_count: 3,
    interests: ["Tennis"], posts: [{ body: "A post that should not appear" }],
  };
  const listings = [
    normalize({ id: "club", name: "Tennis club" }, "Groups"),
    normalize({ id: "open-play", title: "Open play" }, "Events"),
  ];
  const profile = profileContent(person, { own: true, listings });
  assert.match(profile, /profile-avatar[\s\S]*Followers[\s\S]*Following[\s\S]*Activities[\s\S]*profile-bio[\s\S]*Memberships[\s\S]*Edit Profile[\s\S]*Up Next/);
  assert.match(profile, /&lt;script&gt;test&lt;\/script&gt;/);
  assert.doesNotMatch(profile, /Activity log|A post that should not appear|<script>/i);
  const empty = profileContent(person, { own: true, listings: [] });
  assert.doesNotMatch(empty, /Memberships|Up Next/);
});

test("only app-owned protected references request temporary URLs", async () => {
  const { mediaUrl } = await import("../assets/home/media.js");
  const calls = [];
  const client = {
    supabaseUrl: "https://demo.example",
    storage: {
      from(bucket) {
        return {
          async createSignedUrl(path) {
            calls.push([bucket, path]);
            return { data: { signedUrl: "temporary" } };
          },
        };
      },
    },
  };
  const external = "https://other.example/storage/v1/object/public/posts/example.jpg";
  assert.equal(await mediaUrl(client, external), external);
  assert.equal(
    await mediaUrl(client, "https://demo.example/storage/v1/object/authenticated/posts/users/a/test.jpg"),
    "temporary",
  );
  assert.deepEqual(calls, [["posts", "users/a/test.jpg"]]);
});

test("activity options and home sections follow the redesign, with locations in the feed", async () => {
  const { sports } = await import("../assets/home/catalog.js");
  const { samples } = await import("../assets/home/preview.js");
  const { sections, matches } = await import("../assets/home/feed.js");
  assert.deepEqual(sports.slice(0, 8), [
    "Basketball",
    "Volleyball",
    "Tennis",
    "Pickleball",
    "Paddle Ball",
    "Running",
    "Walking",
    "Hiking",
  ]);
  assert.equal(sports.length, 20);
  const items = samples("DFW");
  const rows = sections(items);
  assert.deepEqual(
    rows.map(([name]) => name),
    [
      "This Week",
      "Drop-In",
      "Social & Community Events",
      "Leagues",
      "Communities",
      "Tournaments",
      "Classes",
      "Outdoor Adventures",
      "Indoor",
      "Outdoor",
    ],
  );
  assert.ok(items.every((item) => rows.some(([, entries]) => entries.includes(item))));
  assert.equal(items.filter((i) => matches(i, "Running", "warren park")).length, 3);
  assert.equal(items.filter((i) => matches(i, "Soccer", "coed")).length, 1);
});
test("week rules exclude full and expired events and deduplicate saved schedule entries", async () => {
  const { sections, weekSchedule } = await import("../assets/home/feed.js");
  const now = new Date("2026-12-01T10:00:00Z");
  const base = {
    kind: "Events",
    title: "Drop-in game",
    activities: ["Tennis"],
    start_time: "2026-12-02T10:00:00Z",
  };
  const items = [
    { ...base, id: "1" },
    { ...base, id: "2", capacity: 2, attendee_count: 2 },
    { ...base, id: "3", start_time: "2026-12-08T10:00:00Z" },
    { ...base, id: "4", start_time: "2026-11-29T00:00:00Z" },
  ];
  const rows = Object.fromEntries(sections(items, now));
  assert.deepEqual(rows["This Week"], items.slice(0, 1));
  assert.equal(rows["Drop-In"].length, 3);
  assert.deepEqual(weekSchedule(items, new Set(["1", "3", "4"]), [items[0]], now), items.slice(0, 1));
});
test("shared preview surfaces highlight only viewer involvement and escape display fields", async () => {
  const { groupPage } = await competitions;
  const { previewCard } = await import("../assets/home/cards.js");
  const { normalize } = await import("../assets/home/catalog.js");
  const row = normalize(
    {
      id: "a",
      title: "<script>",
      image_url: "javascript:bad",
      event_categories: [{ categories: { name: "Tennis" } }],
      creator: { name: "<b>Host</b>" },
    },
    "Events",
  );
  const html = previewCard(row);
  assert.doesNotMatch(html, /glass-ring/);
  assert.match(previewCard(row, { involved: true }), /glass-ring/);
  assert.match(html, /Tennis/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>|javascript:|<b>Host/);
  const external = { ...row, listing_source: "external" };
  assert.doesNotMatch(previewCard(external), /glass-ring/);
  assert.match(previewCard(external, { involved: true }), /glass-ring/);
  const venue = previewCard(
    normalize(
      {
        name: "Courts",
        opening_time: "8 AM",
        closing_time: "5 PM",
        city: "Dallas",
        display_photo: { url: "https:\/\/invalid.test", rights: "unverified" },
      },
      "Locations",
    ),
  );
  assert.match(venue, /8 AM – 5 PM/);
  assert.doesNotMatch(venue, /glass-ring|invalid.test/);
  assert.match(groupPage({ id: "g", name: "Team", links: [] }, [], [row]), /preview-event/);
});

test("location previews use only matching venues with valid coordinates", async () => {
  const { mappedVenues, nearby } = await import("../assets/home/location-map.js");
  const { samples } = await import("../assets/home/preview.js");
  const { metros } = await import("../assets/home/catalog.js");
  const { matches } = await import("../assets/home/feed.js");
  for (const metro of Object.keys(metros)) {
    const items = samples(metro);
    const mapped = mappedVenues(items);
    assert.equal(mapped.length, items.filter((i) => i.kind === "Locations").length);
    assert.ok(mapped.some((i) => i.is_indoor));
    assert.ok(mapped.some((i) => !i.is_indoor));
    const filtered = mappedVenues(items.filter((i) => matches(i, "Basketball", "")));
    assert.deepEqual(
      filtered.map((i) => i.kind),
      ["Locations"],
    );
  }
  const venues = Array.from({ length: 9 }, (_, i) => ({
    kind: "Locations",
    latitude: 32 + i / 100,
    longitude: -96,
  }));
  assert.deepEqual(
    mappedVenues([
      ...venues,
      { kind: "Events", latitude: 32, longitude: -96 },
      { kind: "Locations", latitude: null, longitude: -96 },
      { kind: "Locations", latitude: 0, longitude: 0 },
    ]),
    venues,
  );
  const preview = nearby(venues);
  assert.equal(preview.length, 6);
  assert.equal(preview[0], venues[4]);
  assert.equal(venues.length, 9);
});

test("the homepage links to the brand and partner sites and keeps a compact copyright footer", () => {
  const home = readFileSync(require.resolve("../index.html"), "utf8");
  const brands = readFileSync(require.resolve("../brands/index.html"), "utf8");
  const header = home.match(/<header[^>]*>[^]*?<\/header>/)[0];
  assert.doesNotMatch(header, /How it works|Log in|Sign up|href="#guide"|href="\/brands\/"/);
  const nav = header.match(/<nav class="public-nav"[^>]*>[^]*?<\/nav>/)[0];
  assert.deepEqual([...nav.matchAll(/<a class="pill[^"]*" href="([^"]+)">([^<]+)<\/a>/g)].map(([, url, text]) => [text, url]), [
    ["For Brands", "https://brands.awnbeat.com/"],
    ["For Partners", "https://partners.awnbeat.com/"],
  ]);
  const footer = home.match(/<footer[^>]*>[^]*?<\/footer>/)[0];
  assert.match(footer, /© 2026 Awnbeat, Inc\./);
  assert.deepEqual([...footer.matchAll(/href="([^"]+)"/g)].map((match) => match[1]), [
    "/", "/support/", "/terms/", "/privacy/",
  ]);
  const marketingHeader = brands.match(/<header>[^]*?<\/header>/)[0];
  assert.doesNotMatch(marketingHeader, /<button|nav-links/);
  assert.deepEqual([...marketingHeader.matchAll(/href="([^"]+)"/g)].map((match) => match[1]), [
    "#main", "https://awnbeat.com/", "#contact",
  ]);
  assert.match(brands, /href="mailto:info@awnbeat.com/);
  assert.match(brands, /id="examples"/);
});

test("Explore and the business pages use the Awnbeat home wordmark", () => {
  const read = name => readFileSync(require.resolve(name), "utf8");
  const pages = [
    [read("../index.html"), "/"],
    [read("../brands/index.html"), "https://awnbeat.com/"],
    [read("../partners/index.html"), "https://awnbeat.com/"],
    [require("../api/_partner-contact-page").gate, "https://awnbeat.com/", "/assets/partner-contact/awnbeat-logo.png"],
  ];
  for (const [page, href, logo = "/awnbeat-logo-mark.png"] of pages) {
    const header = page.match(/<header[^>]*>[^]*?<\/header>/)[0];
    const wordmark = header.match(/<a class="awnbeat-wordmark" href="([^"]+)" aria-label="Awnbeat home">([^]*?)<\/a>/);
    assert.equal(wordmark?.[1], href);
    assert.equal(wordmark[2].match(/^<img src="([^"]+)"[^>]*>Awnbeat$/)?.[1], logo);
    assert.match(page, /href="\/assets\/wordmark\.css"/);
  }
});

test("the public homepage renders the light atmosphere field without the animated header", () => {
  const home = readFileSync(require.resolve("../index.html"), "utf8");
  const css = readFileSync(require.resolve("../assets/home/landing.css"), "utf8");
  assert.match(home, /<body>\s*<div class="atmosphere-field" aria-hidden="true"><\/div>/);
  assert.match(css, /body:not\(\.signed\)\s*\{[^}]*color-scheme:\s*only light/);
  assert.match(css, /body:not\(\.signed\)\s*>\s*\.atmosphere-field\s*\{[^}]*--field:\s*var\(--green\)[^}]*--second-field:\s*var\(--green\)/);
});

test("the homepage sports strip contains only sports stickers without controls", () => {
  const home = readFileSync(require.resolve("../index.html"), "utf8");
  const strip = home.match(/<div class="sports-strip"[^>]*>[^]*?<\/div>/)[0];
  assert.doesNotMatch(strip, /<button|data-moment/);
  assert.equal(strip.replace(/<[^>]*>/g, "").trim(), "");
  assert.deepEqual([...strip.matchAll(/alt="([^"]+)"/g)].map((m) => m[1]), [
    "Basketball", "Tennis", "Volleyball", "Pickleball", "Soccer", "Baseball", "Flag football", "Hockey",
  ]);
});

test("benefits link to the form, which opens an editable, prefilled Calendly embed", () => {
  const html = readFileSync(require.resolve("../brands/index.html"), "utf8");
  const script = readFileSync(require.resolve("../brands/examples.js"), "utf8");
  const panels = {};
  const buttons = Array.from(html.matchAll(/aria-controls="(\w+)">\s*([^<]+)<\/button>/g), ([, id, label]) => {
    assert.ok(html.includes('id="' + id + '"'));
    const link = new EventTarget();
    panels[id] = { id, querySelector: () => link };
    return Object.assign(new EventTarget(), {
      textContent: label,
      getAttribute: () => id,
      setAttribute() {},
    });
  });
  assert.deepEqual(
    buttons.map((button) => button.textContent.trim()),
    ["Focused reach", "Real experience", "Hot topic"],
  );
  const controls = { querySelectorAll: () => buttons };
  const brief = Object.assign(new EventTarget(), {
    elements: {
      businessName: { value: " Run & Fit " },
      fullName: { value: " Alex Park " },
      email: { value: "alex+team@example.com" },
      budget: { value: "Under $1,000" },
      primaryGoals: { value: " Grow awareness & drive product trials " },
      productCategory: { value: " Beverages " },
    },
  });
  const location = { hostname: "brands.awnbeat.com" };
  const discovery = "https://calendly.com/jay-awnbeat/awnbeat-network-discovery";
  const calendarLink = { href: html.match(/id="calendar-link"\s+href="([^"]+)"/)[1] };
  assert.equal(calendarLink.href, discovery);
  const calendar = {
    replaceChildren(frame) {
      this.frame = frame;
    },
  };
  const edit = new EventTarget();
  const booking = { hidden: true };
  const elements = {
    "#brief": brief,
    ".switcher": controls,
    "#calendar": calendar,
    "#calendar-link": calendarLink,
    "#edit-brief": edit,
    "#booking": booking,
    "#contact-intro": {},
    "#contact-title": { textContent: "Let’s talk about your campaign.", focus() {}, scrollIntoView() {} },
  };
  vm.runInNewContext(script, {
    location,
    URL,
    document: {
      createElement: (tag) => ({ tag }),
      querySelector: (selector) => elements[selector],
      getElementById: (id) => panels[id],
    },
  });
  for (const button of buttons) {
    button.dispatchEvent(new Event("click"));
    const active = panels[button.getAttribute("aria-controls")];
    assert.deepEqual(
      Object.values(panels).filter((panel) => !panel.hidden),
      [active],
    );
    active.querySelector("a").dispatchEvent(new Event("click"));
    assert.ok(!brief.hidden && booking.hidden);
  }
  assert.equal(location.href, undefined);
  assert.equal(brief.dispatchEvent(new Event("submit", { cancelable: true })), false);
  assert.equal(location.href, undefined);
  assert.ok(brief.hidden && !booking.hidden);
  assert.equal(calendar.frame.tag, "iframe");
  assert.match(calendar.frame.title, /Awnbeat Network/);
  const embed = new URL(calendar.frame.src);
  const direct = new URL(calendarLink.href);
  for (const url of [embed, direct]) {
    assert.equal(url.origin + url.pathname, discovery);
    assert.equal(url.searchParams.get("name"), "Alex Park");
    assert.equal(url.searchParams.get("email"), "alex+team@example.com");
    assert.equal(
      url.searchParams.get("a1"),
      [
        "Business name — Run & Fit",
        "Budget range — Under $1,000",
        "Primary goals — Grow awareness & drive product trials",
        "Product category — Beverages",
      ].join("\n"),
    );
  }
  assert.equal(embed.searchParams.get("embed_domain"), location.hostname);
  assert.equal(embed.searchParams.get("embed_type"), "Inline");
  assert.equal(direct.searchParams.has("embed_type"), false);
  edit.dispatchEvent(new Event("click"));
  assert.ok(!brief.hidden && booking.hidden);
  assert.equal(calendar.frame, undefined);
  assert.equal(calendarLink.href, discovery);
  assert.equal(brief.elements.primaryGoals.value, " Grow awareness & drive product trials ");
  brief.elements.businessName.value = "Runner #2";
  brief.dispatchEvent(new Event("submit", { cancelable: true }));
  assert.match(new URL(calendar.frame.src).searchParams.get("a1"), /^Business name — Runner #2/);
  panels.reach.querySelector("a").dispatchEvent(new Event("click"));
  assert.ok(!brief.hidden && booking.hidden);
});

test("brand questions follow the intake form and explain geography and costs", () => {
  const html = readFileSync(require.resolve("../brands/index.html"), "utf8");
  assert.match(html, /<form id="brief"[^]*?<\/form>[^]*?<section id="questions"/);
  const faq = html.split('<section id="questions"')[1].split("</section>")[0];
  assert.equal(faq.match(/<summary>/g).length, 4);
  assert.match(faq, /<ul>\s*<li>/);
  assert.match(faq, /Where will I reach people\?<\/summary>\s*<p>[^<]*local games/);
  assert.match(faq, /any additional costs\./);
  assert.doesNotMatch(faq, /checkbox|<output|How will I know|shipping|cities or neighborhoods/);
});

test("marketing uses the shared animated backdrop across the whole page", () => {
  const page = readFileSync(require.resolve("../brands/index.html"), "utf8");
  assert.ok(page.includes('href="/assets/home/cards.css"'));
  assert.match(page, /<body class="awn-atmosphere">\s*<div class="atmosphere-field" aria-hidden="true"><\/div>/);
});

test("Awnbeat Network highlights offline opportunities in local communities", () => {
  const page = readFileSync(require.resolve("../brands/index.html"), "utf8");
  const planner = readFileSync(require.resolve("../brands/examples.js"), "utf8");
  assert.match(page, /<h2>Go beyond impressions\. Create real connections\.<\/h2>/);
  const process = page.match(/<section id="why"[^]*?<\/section>/)[0];
  assert.match(process, /Community-powered marketing at scale/);
  assert.match(process, /How an Awnbeat campaign works/);
  assert.deepEqual(
    [...process.matchAll(/<h3>([^<]+)<\/h3>/g)].map(([, title]) => title),
    [
      "You share your campaign plans",
      "We match you with local groups",
      "We send campaign offers",
      "Hosts launch your campaign",
      "You get an in-depth report",
    ],
  );
  assert.doesNotMatch(page, /\bTexas\b/i);
  const hero = page.match(/<section class="hero wrap">([^]*?)<\/section>/)[1];
  assert.match(hero, /<h1>Don’t build an audience\.<br \/>Activate one\.<\/h1>/);
  assert.match(hero, /Awnbeat Network connects your brand with local sports and fitness communities/);
  assert.doesNotMatch(hero, /<ul|Communities you can reach with Awnbeat/);
  assert.match(hero, /href="#contact">Request a call/);
  assert.match(process, /proprietary machine learning algorithm/);
  assert.doesNotMatch(page, /\bAI\b|artificial intelligence/i);
  assert.doesNotMatch(page.replace(/<section id="advantage"[^]*?<\/section>/, "") + planner, /sponsor/i);
  assert.doesNotMatch(
    page + planner,
    /same club|one club|first season|Dallas.?(Fort Worth)?|DFW|after the first hello|campaign type/i,
  );
});

test("The budget example follows industry research and precedes the campaign process", () => {
  const page = readFileSync(require.resolve("../brands/index.html"), "utf8");
  assert.doesNotMatch(page, /launch-photo|Sports drink launch|Plan a product launch/);
  const research = page.match(/<section id="research"[^]*?<\/section>/)[0];
  const findings = [...research.matchAll(/<li>[^]*?<strong>(\d+%)[^]*?href="([^"]+)"[^]*?<\/li>/g)];
  assert.deepEqual(findings.map(([, percent, url]) => [percent, new URL(url).hash]), [
    ["95%", "#page=3"], ["92%", "#page=9"], ["61%", "#page=49"],
  ]);
  assert.match(research, /working professionals/);
  assert.match(research, /more inclined to buy/);
  assert.doesNotMatch(research, /\bdecal\b/);
  assert.match(research, /Industry research/);
  const afterResearch = page.slice(page.indexOf(research) + research.length).trimStart();
  const example = afterResearch.match(/^<section id="advantage"[^]*?<\/section>/)[0];
  assert.ok(afterResearch.slice(example.length).trimStart().startsWith('<section id="why"'));
  assert.match(example, /How far could \$5,000 go\?/);
  assert.match(example, /Make your marketing budget go further/);
  assert.match(example, /href="#contact">\s*Request a call/);
  const counts = [...example.matchAll(/<strong>(\d+) events<\/strong>/g)].map((m) => Number(m[1]));
  assert.deepEqual(counts, [20, 2]);
  const [community, traditional] = counts;
  const comparison = example.match(/<div class="comparison">[^]*?<\/div>/)[0];
  assert.ok(comparison.includes(community / traditional + "×</strong> As many activation opportunities"));
  assert.ok(comparison.includes((1 - traditional / community) * 100 + "%</strong> lower cost per event"));
  const budget = example.match(/<figure class="budget">[^]*?<\/figure>/)[0];
  assert.match(budget, /<p>Awnbeat Network<\/p>\s*<strong>20 events<\/strong>/);
  const targets = budget.match(/<div class="campaign-targets">[^]*?<\/div>/)[0];
  assert.match(targets, /Illustrative campaign targets/);
  assert.deepEqual([...targets.matchAll(/<li><strong>(\d+\+)<\/strong> <span>([^<]+)<\/span><\/li>/g)].map(
    ([, count, label]) => [count, label],
  ), [
    ["20+", "Community partnerships"],
    ["100+", "Brand touchpoints"],
    ["20+", "Community audiences"],
  ]);
  assert.match(budget, /<\/ul>\s*<\/div>\s*<\/figure>$/);
});

test("the Brands page uses a single scheduling path and loads the calendar only on submission", () => {
  const page = readFileSync(require.resolve("../brands/index.html"), "utf8");
  const ids = Array.from(page.matchAll(/\sid="([^"]+)"/g), (match) => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const [, id] of page.matchAll(/href="#([^"]+)"/g)) {
    assert.ok(ids.includes(id), "Missing section " + id);
  }
  const actions = Array.from(page.matchAll(/<a class="cta(?: [^"]*)?" href="([^"]+)"/g), (m) => m[1]);
  assert.ok(actions.length > 0);
  assert.ok(actions.every((href) => href === "#contact"));
  const form = page.match(/<form id="brief"[^]*?<\/form>/)[0];
  assert.match(form, />Business name/);
  assert.doesNotMatch(form, /Brand name|Campaign density|Geographic reach|Type of community|communityType|type="checkbox"/i);
  for (const field of ["businessName", "fullName", "email", "budget", "primaryGoals", "productCategory"]) {
    assert.ok(form.includes('name="' + field + '"'));
  }
  assert.match(form, /Primary goals\s*<input\s+name="primaryGoals"[^>]*\brequired\b/);
  const budget = form.match(/<select name="budget" required>([^]*?)<\/select>/)[1];
  assert.deepEqual([...budget.matchAll(/<option>([^<]+)<\/option>/g)].map((match) => match[1]), [
    "Under $1,000", "$1,000–$4,999", "$5,000–$9,999", "$10,000+",
  ]);
  assert.doesNotMatch(page, /name="(market|audience|timing)"/);
  const media = { reach: "focused-reach", recall: "real-experience", recommendations: "hot-topic" };
  for (const [id, photo] of Object.entries(media)) {
    const panel = page.split('id="' + id + '"')[1].split("</article>")[0];
    assert.match(panel, /href="#contact"/);
    const sources = [...panel.matchAll(/<img\s+src="([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(sources, [`/brands/${photo}.webp`]);
    assert.match(panel, /alt="[^"]+"/);
    require.resolve(".." + sources[0]);
  }
  assert.equal(page.match(/class="media" data-slot=/g).length, 2);
  assert.doesNotMatch(page, /<video|<iframe|Send the draft in your email app/);
});

test("the Brands and partner domains have their own homepages", () => {
  const { redirects, rewrites } = require("../vercel.json");
  const home = rewrites.filter((rule) => rule.source === "/");
  assert.deepEqual(home, [{
    source: "/",
    has: [{ type: "host", value: "brands.awnbeat.com" }],
    destination: "/brands/index.html",
  }, {
    source: "/",
    has: [{ type: "host", value: "partners.awnbeat.com" }],
    destination: "/partners/index.html",
  }]);
  assert.deepEqual(redirects.find(rule => rule.has?.some(({ value }) => value === "marketing.awnbeat.com")), {
    source: "/:path*",
    has: [{ type: "host", value: "marketing.awnbeat.com" }],
    destination: "https://brands.awnbeat.com/:path*",
    permanent: true,
  });
  const brands = readFileSync(require.resolve("../brands/index.html"), "utf8");
  assert.match(brands, /<link rel="canonical" href="https:\/\/brands\.awnbeat\.com\/"\s*\/>/);
  assert.match(brands, /<meta property="og:url" content="https:\/\/brands\.awnbeat\.com\/"\s*\/>/);
  assert.match(brands, /<meta property="og:image" content="https:\/\/brands\.awnbeat\.com\/brands\/post-run\.jpg"\s*\/>/);
  assert.ok(rewrites.some(({ source, has, destination }) => source === "/contact" &&
    has?.some(({ type, value }) => type === "host" && value === "partners.awnbeat.com") &&
    destination === "/api/partner-contact"));
});

test("the partner homepage gives new organizers and invitees separate entry points", () => {
  const page = readFileSync(require.resolve("../partners/index.html"), "utf8");
  assert.match(page, /<link rel="canonical" href="https:\/\/partners\.awnbeat\.com\/"\s*\/>/);
  assert.match(page, /href="mailto:jay@awnbeat\.com\?subject=Awnbeat%20Partner%20List">Email to join/);
  assert.match(page, /href="https:\/\/partners\.awnbeat\.com\/contact">Partner contact form/);
  assert.match(page, /href="https:\/\/brands\.awnbeat\.com\/">For Brands/);
  assert.doesNotMatch(page, /<(?:form|iframe)\b/);
});
