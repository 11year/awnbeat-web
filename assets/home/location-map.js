// LocationsView previews six nearby places. Use the filtered area's center
// so changing a metro or a sport works without requesting GPS permission.
export function mappedVenues(items) {
  return items.filter(
    ({ kind, latitude, longitude }) =>
      kind === "Locations" &&
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      Math.abs(latitude) <= 85 &&
      Math.abs(longitude) <= 180 &&
      (latitude !== 0 || longitude !== 0),
  );
}

export function nearby(venues) {
  if (venues.length <= 6) return venues;
  const mid = (key) => venues.map((v) => v[key]).sort((a, b) => a - b)[Math.floor(venues.length / 2)];
  const lat = mid("latitude"),
    lon = mid("longitude");
  const dx = Math.cos((lat * Math.PI) / 180);
  const distance = (v) => (v.latitude - lat) ** 2 + ((v.longitude - lon) * dx) ** 2;
  return [...venues].sort((a, b) => distance(a) - distance(b)).slice(0, 6);
}

export function mountMap(parent, venues, open, requestSignIn) {
  const section = document.createElement("section");
  section.className = "places";
  section.innerHTML = `<h2>Locations</h2>
 <div class="places-frame">
  <div class="places-map" role="region" aria-label="Map of matching locations"></div>
  <button class="map-toggle" aria-expanded="false" aria-label="Expand locations map">
   <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10V4h6M14 20h6v-6M4 4l6 6m4 4 6 6"/></svg>
  </button>
  <div class="map-key"></div>
 </div>`;
  parent.append(section);
  const frame = section.querySelector(".places-frame");
  const target = section.querySelector(".places-map");
  const key = section.querySelector(".map-key");
  const toggle = section.querySelector(".map-toggle");
  const shortList = nearby(venues);
  let map,
    markers,
    zoom,
    disposed = false,
    expanded = false;
  const position = (place) => [place.latitude, place.longitude];
  const resize = new ResizeObserver(() => map?.invalidateSize({ animate: false }));
  function draw() {
    const L = window.L;
    const visible = expanded ? venues : shortList;
    key.textContent = visible.length === 1 ? "1 location" : visible.length + " locations";
    map.invalidateSize({ animate: false });
    map.fitBounds(visible.map(position), { padding: [48, 46], maxZoom: 15, animate: false });
    markers.clearLayers();
    for (const place of visible) {
      const label = document.createElement("span");
      label.textContent = place.title;
      const point = position(place);
      const color = place.is_indoor ? "#197ea9" : "#14855b";
      // Keep the small preview keyboard accessible and use a canvas for large city catalogs.
      const marker =
        visible.length > 60
          ? L.circleMarker(point, { radius: 7, weight: 2, color: "#fff", fillColor: color, fillOpacity: 1 })
          : L.marker(point, {
              title: place.title,
              icon: L.divIcon({
                className: "venue-point",
                iconSize: [36, 36],
                html: `<span style="background:${color}"></span>`,
              }),
            });
      marker
        .bindTooltip(label, { direction: "top", offset: [0, -10] })
        .on("click", () => open(place))
        .addTo(markers);
      const el = marker.getElement();
      if (el) el.setAttribute("aria-label", place.title);
    }
  }
  function changeSize() {
    if (requestSignIn) return requestSignIn();
    if (!map) return;
    expanded = !expanded;
    frame.classList.toggle("expanded", expanded);
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.setAttribute("aria-label", expanded ? "Collapse locations map" : "Expand locations map");
    toggle
      .querySelector("path")
      .setAttribute(
        "d",
        expanded ? "M10 4v6H4m10 10v-6h6M4 4l6 6m4 4 6 6" : "M4 10V4h6M14 20h6v-6M4 4l6 6m4 4 6 6",
      );
    if (expanded) zoom.addTo(map);
    else zoom.remove();
    for (const handler of [map.dragging, map.touchZoom, map.doubleClickZoom, map.keyboard])
      handler[expanded ? "enable" : "disable"]();
    draw();
  }
  async function init() {
    try {
      await import("/assets/vendor/leaflet-1.9.4/dist/leaflet.js");
      if (disposed) return;
      const L = window.L;
      map = L.map(target, {
        preferCanvas: true,
        zoomControl: false,
        scrollWheelZoom: false,
        dragging: false,
        touchZoom: false,
        keyboard: false,
        boxZoom: false,
        doubleClickZoom: false,
        zoomAnimation: false,
      });
      map.attributionControl.setPrefix(false);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>',
      }).addTo(map);
      markers = L.layerGroup().addTo(map);
      zoom = L.control.zoom();
      map.on("click", () => {
        if (!expanded) changeSize();
      });
      toggle.onclick = changeSize;
      frame.onkeydown = (e) => {
        if (e.key === "Escape" && expanded) {
          changeSize();
          toggle.focus();
        }
      };
      draw();
      resize.observe(target);
    } catch {
      section.hidden = true;
    }
  }
  const observer = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) {
      observer.disconnect();
      init();
    }
  });
  observer.observe(section);
  return () => {
    disposed = true;
    observer.disconnect();
    resize.disconnect();
    map?.remove();
    map = null;
  };
}
