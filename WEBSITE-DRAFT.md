# Awnbeat web draft

Run `node scripts/preview.js` with Node 22.12+ from the repo root. Refresh the page after changing browser files and restart the process for server templates. Run `node --test scripts/website.test.js` to check the templates, callbacks and catalog.

- [Homepage](http://127.0.0.1:4180/) uses the existing Supabase project configuration. Real sign-ins, registrations, messages, posts and purchases here can affect the live service.
- [Guest discovery](http://127.0.0.1:4180/?explore=1&city=DFW) shows the public catalog in the existing feed. Visitors can scroll and use the carousel arrows. Selecting a listing, filter, map location or member action opens sign-in. When a city has no activities, a labeled sample row appears separately from actual venues.
- [For Brands](http://127.0.0.1:4180/brands/) presents grassroots campaigns across local sports and fitness groups. Each benefit link opens the call form. Visitors enter their business name, full name, business email, budget range, campaign density and product category. Density options are City, Region and Multi-city/region. Product category accepts suggestions or custom text. The budget is the prospect’s estimate. No packages are displayed. Choose a time loads the Awnbeat Network Discovery calendar inline. Calendly receives the name and email plus the business name, budget, density and product category in the first custom question (meeting preparation). Keep that question first if editing the event. The visitor must confirm a time in Calendly to complete the booking. The site does not save a separate lead.
- [Member preview](http://127.0.0.1:4180/?preview=1) uses sample data and browser storage. The sample pages use the same detail templates. Preview creation saves drafts on the preview profile. Payments and real account actions are excluded.
- [Group](http://127.0.0.1:4180/sample/sample-DFW-3), [league](http://127.0.0.1:4180/sample/sample-DFW-2), [tournament](http://127.0.0.1:4180/sample/sample-DFW-4) and [event](http://127.0.0.1:4180/sample/sample-DFW-0) examples are served only by the local preview server.

## Editing guide

| Area | Files |
| --- | --- |
| Homepage copy, device screenshots and structure | `index.html` |
| Homepage layout, app tour and Brands stickers | `assets/home/landing.css` |
| Shared navigation and account dialog | `assets/home/site.css` |
| Member navigation, city, activities and horizontal lists | `assets/home/feed.css` |
| Awnbeat Network page, FAQ, benefits and contact | `brands/index.html`, `brands/brands.css`, `brands/navigation.js`, `brands/examples.js` |
| Venue preview and expandable map | `assets/home/location-map.js`, `assets/home/feed.css` |
| Home sections and schedule rules | `assets/home/feed.js` |
| Shared event, competition, community and location previews, glass borders and animated background | `assets/home/cards.js`, `assets/home/cards.css` |
| City picker, app tour, slide captions and sign-in | `assets/home/home.js` |
| Compressed homepage art | `assets/home/landing/` uses copies of photos, For Brands sticker sheets, sports icons and the Saturday Pickup screen |
| Feed photographs | `assets/home/{events,leagues,tournaments,groups}.jpg` |
| Metro definitions, activity matching and listing data | `assets/home/catalog.js` |
| Signed-in suggestions, saved items, location details and filters | `assets/home/discover.js` |
| Profiles, posts, creation, messages and notifications | `assets/home/members.js` |
| Detail pages | `api/event.js`, `lib/competitions.js`, `assets/event-detail/web.css` |
| Group membership, registration and saves | `assets/event-detail/participate.js` |
| Schedule, history, activity log, event hosting and payouts | `api/dashboard.js`, `assets/dashboard/` |
| Sample content | `assets/home/preview.js`, `scripts/samples.js` |

The location map uses the current search, activity and saved selections. It shows up to six venues closest to the middle of the matching area. Expand it to see all mapped results. Venues without coordinates still appear as cards. The local preview uses sample coordinates. The label Dallas-Fort Worth keeps the existing DFW key for saved preferences and sample links.

## Before releasing

The map uses locally bundled Leaflet 1.9.4 with attributed OpenStreetMap tiles fetched only when the preview comes into view. Review the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) before launch and choose a hosted tile provider if traffic requires it.

The public homepage pairs the volleyball photo with a tennis match. Its carousel uses the app’s full-color `onboarding-colored-activity-*` stickers, with names in the image alt text. The discovery section uses Awnbeat’s primary nature green (`#8cd9a6`). The first three tour choices show device screenshots. Log Feed uses two sample community posts until its device screenshots arrive. Replace the contents of `#screens-log` and remove its `post-pair` class when switching to devices. The download section uses the transparent `community-jog.webp` illustration.

Signed-in suggestions use the selected metro, taking one listing per type where possible and filling remaining slots from available results. Home uses the recreation sections from the Awnbeat redesign, followed by Indoor and Outdoor locations. Empty sections are hidden. A fallback row keeps uncategorized listings accessible. Your Schedule combines joined activities with saved events and league starts in the current metro for the next seven days. The activity selector starts with the first eight activities in the app’s order. Select More to expand it, tap a selected activity to clear it, or choose a heading for the complete section.

Feed cards use the animated border when the viewer has saved the listing or is involved through hosting, attendance, membership, registration, or a venue booking. Venue hours and approved cover images come from location metadata. Cards fall back to activity artwork when pictures are unavailable.

The feed and detail pages share the animated background. An event plan saves the listing and records a browser-local status for that account. Removing the plan keeps the bookmark. Use Join for eligible Awnbeat listings and Visit Link for listings with an external organizer.

The existing Supabase access rules apply. Validate user-specific data with staging accounts, including OAuth callback allowlists, email confirmation, membership, chat, registration, cancellations and checkout. No schema changes or production writes were made during development. Confirm the existing web migrations have been applied to the target project.

Paid league and tournament registration, private group deep links, some chat links and poll actions still rely on iOS. Full app-level organizer tools, in-app payment and booking flows, video and chat uploads, push delivery, and native recommendation ranking are outside the current implementation. The shared log feed and camera capture are intentionally absent.

## Awnbeat Marketing media

The [marketing domain](https://marketing.awnbeat.com/) uses a host-specific rewrite to serve `brands/index.html` at the root. The header pairs the Awnbeat Marketing logo with a link to the call form. The campaign buttons use Awnbeat’s primary green (`#8cd9a6`) with dark text.

Each benefit uses a single uncropped pickleball photo. The WebP files in `brands/` are named `focused-reach.webp`, `real-experience.webp` and `hot-topic.webp` to match the tabs. The post-run photo remains the social preview.
