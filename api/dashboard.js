const paths = {
  profile: '<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  link: '<path d="m10 13 4-4m-5 1-3 3a3.5 3.5 0 0 0 5 5l3-3m-4-6 3-3a3.5 3.5 0 0 1 5 5l-3 3"/>',
  post: '<path d="m14 5 5 5M4 20l5-1L21 7l-5-5L4 14z"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="m5 6 12-4 1 4m3 5h-6v4h6"/>',
  menu: '<path d="M3 6h18M3 12h14M3 18h18"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>'
};
const glyph = name =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
const nav = icon => `<nav class="side-nav" aria-label="Dashboard">
  <a href="/">${glyph("menu")}Discover</a>
  <button data-action="profile" aria-current="page">${glyph("profile")}My profile</button>
  <button data-action="schedule">${icon("calendar")}Schedule</button>
  <hr>
  <button data-action="host">${glyph("plus")}Create event</button>
  <button data-action="join">${glyph("link")}Join by link</button>
  <button data-action="post">${glyph("post")}Create post</button>
  <button data-action="payouts">${glyph("wallet")}Payout dashboard</button>
</nav>`;
const brand = `<a href="/" class="brand" aria-label="Awnbeat home"><img alt="" src="/awnbeat-logo-mark.png">Awnbeat</a>`;
const close = `<button class="square close" type="button" data-close aria-label="Close">${glyph("close")}</button>`;
const action = (name, label, symbol, style = "outline") =>
  `<button class="btn ${style}" data-action="${name}">${glyph(symbol)}${label}</button>`;

module.exports = async function handler(req, res) {
  const { authDialog, icon } = await import("../lib/detail.mjs");
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(`<!doctype html><html lang="en"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
  <meta name="robots" content="noindex,nofollow"><title>My dashboard | Awnbeat</title>
  <link rel="icon" href="/awnbeat-favicon.png"><link rel="stylesheet" href="/assets/typography.css">
  <link rel="stylesheet" href="/assets/event-detail/event.css">
  <link rel="stylesheet" href="/assets/dashboard/dashboard.css">
  <script defer src="/assets/vendor/supabase-2.120.0/supabase.js"></script>
  <script defer src="/assets/dashboard/dashboard.js"></script><script defer src="/assets/event-detail/auth.js"></script>
  </head><body><a class="skip" href="#main">Skip to profile</a>
  <aside class="sidebar">${brand}${nav(icon)}<a class="support" href="/support/">Help &amp; support</a></aside>
  <dialog id="drawer" aria-label="Dashboard menu"><div class="drawer-head">${brand}${close}</div>${nav(icon)}<a class="support" href="/support/">Help &amp; support</a></dialog>
  <div class="workspace"><header class="topbar"><button class="square" id="menu-toggle" aria-label="Open dashboard menu" aria-haspopup="dialog" aria-expanded="false" aria-controls="drawer">${glyph("menu")}</button>
  <div><h1 id="profile-name">Your profile</h1><p id="profile-handle" hidden></p></div>
  <button class="btn outline" id="account-button" aria-haspopup="dialog">Sign in</button></header>
  <main id="main" tabindex="-1"><section class="profile-card" aria-labelledby="profile-name">
    <div class="profile-overview">
      <div id="profile-avatar" class="profile-avatar" aria-hidden="true">${glyph("profile")}</div>
      <dl class="profile-stats">${["Followers","Following","Activities"].map(label =>
        `<div><dt>${label}</dt><dd id="stat-${label.toLowerCase()}">—</dd></div>`).join("")}</dl>
    </div>
    <div class="profile-about"><p id="profile-meta">Sign in to see your profile.</p><p id="profile-bio" hidden></p></div>
    <div class="buttons">${action("host","Create event","plus","primary")}${action("join","Join by link","link")}</div>
  </section>
  <section id="schedule" aria-label="Profile events" tabindex="-1">
    <div class="profile-tabs" role="tablist" aria-label="Profile events">
      <button id="tab-schedule" role="tab" aria-controls="event-list" aria-selected="true">Schedule</button>
      <button id="tab-history" role="tab" aria-controls="event-list" aria-selected="false" tabindex="-1">History</button>
      <button id="tab-log" role="tab" aria-controls="event-list" aria-selected="false" tabindex="-1">Activity log</button>
    </div>
    <div id="event-list" role="tabpanel" aria-labelledby="tab-schedule" tabindex="0"><div id="agenda-list" aria-live="polite"></div></div>
  </section><p id="page-status" role="status"></p>
  <section id="connect-screen" aria-labelledby="connect-title" hidden><div class="section-heading"><h2 tabindex="-1" id="connect-title">Payout setup</h2><button id="back-payouts" class="btn outline">Back to payouts</button></div><div id="connect-mount"></div><p id="connect-status" role="status"></p></section>
  </main></div>
  <dialog class="sheet" id="action-dialog" aria-labelledby="action-title"><div class="sheet-head"><h2 id="action-title"></h2>${close}</div>
  <form id="host-form" hidden><label>Event name<input name="title" maxlength="50" required></label>
  <div class="pair"><label>Starts<input type="datetime-local" name="start" required></label><label>Ends (optional)<input type="datetime-local" name="end"></label></div>
  <div class="pair"><label>City<input name="city" maxlength="70" required placeholder="Dallas"></label>
  <label>Activity<select name="category"><option value="">Other</option></select></label></div>
  <label>Location<input name="venue" maxlength="200" required placeholder="Venue or street address"></label>
  <div class="pair"><label>Capacity (optional)<input name="capacity" type="number" min="1" max="1000000" step="1" placeholder="Unlimited"></label>
  <label>Admission<select name="admission"><option value="free">Free</option><option value="paid">Paid</option></select></label></div>
  <label id="price-field" hidden>Ticket price (USD)<input name="price" type="number" min="0.50" step="0.01" max="999999"></label>
  <label>Description (optional)<textarea name="description" rows="3" maxlength="2000"></textarea></label>
  <label>Cover photo (optional)<input name="cover" type="file" accept="image/jpeg,image/png,image/webp"></label>
  <p class="hint">Published events are public and can be joined with a link. Times use your local time zone.</p><button class="btn primary">Publish event</button></form>
  <form id="post-form" hidden><label>Your post<textarea name="body" rows="5" maxlength="1000" required placeholder="What would you like to share?"></textarea></label><label>Photo (optional)<input name="picture" type="file" accept="image/jpeg,image/png,image/webp"></label><p class="hint">This post will appear on your Awnbeat profile.</p><button class="btn primary">Publish post</button></form>
  <form id="join-form" hidden><label>Event link<input name="link" required placeholder="https://awnbeat.com/events/…" inputmode="url"></label><button class="btn primary">View event</button></form>
  <div id="event-panel" hidden></div><div id="payout-panel" hidden></div><div id="confirmation" hidden></div>
  <p id="action-status" role="status"></p></dialog>${authDialog()}
  </body></html>`);
};
