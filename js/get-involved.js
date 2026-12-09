/* =====================================================================
   Get Involved page
   1. Tabs + routing  (?tab=interest  ?form=adopt|host|vision  ?parcel=id)
   2. Parcel viewer   (Mapbox map + real footprints, data from content/parcels.yml + content/map/)
   3. Interest forms  (picker, adopt/host/vision forms, sketch widget)
   ===================================================================== */
(async function () {
  await GU.ready;
  const { $, $$, esc } = GU;
  const isMobile = () => matchMedia("(max-width: 860px)").matches;
  const headerH = () => $(".site-header")?.offsetHeight || 64;

  let parcels = [];
  try { parcels = await GU.loadYAML("content/parcels.yml"); }
  catch (e) { console.error(e); GU.toast("Could not load content/parcels.yml — check it for a typo."); }
  const byId = Object.fromEntries(parcels.map((p) => [p.id, p]));

  const STATUS = {
    vacant: { label: "Vacant Retail", badge: "" },
    popup: { label: "Pop-up ready", badge: "badge--popup" },
    soon: { label: "Activation underway", badge: "badge--soon" },
    active: { label: "Active", badge: "badge--active" },
  };

  /* =================================================================
     2. PARCEL VIEWER  (Mapbox GL + real LA County building footprints)
        settings: content/map/map.yml · shapes: content/map/*.geojson
     ================================================================= */
  const wrap = $("#map-wrap"), viewer = $("#viewer"), panel = $("#parcel-panel"), scroll = $("#panel-scroll"), mapEl = $("#map");
  const COLOR = { vacant: "#f5b301", popup: "#3aa6dc", soon: "#9b74db", active: "#2fbf9c" };
  const TINT = { vacant: "#fde7ad", popup: "#c9e8f7", soon: "#e6dafb", active: "#c8f3e7" };
  const SEL = "#0d2433", GREY = "#e3e8ec";
  const BLANK_STYLE = { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#f2f4f6" } }] };
  let map = null, cfg = {}, mode = "plan", current = null, filter = "all";
  let mapReady = false, layersReady = false, usingFallback = false, buildings = null, context = null;
  const hint = $("#map-hint"), tip = $("#map-tip");
  const hideHint = () => { hint.style.opacity = 0; };

  const visible = () => parcels.filter((p) => filter === "all" || p.status === filter);
  const bidToParcel = () => Object.fromEntries(parcels.map((p) => [String(p.footprint), p]));

  /* colour expressions (re-built whenever the filter or selection changes) */
  const matchStatus = (table, fallback) => ["match", ["get", "status"], ...Object.entries(table).flat(), fallback];
  const inFilter = () => (filter === "all" ? true : ["==", ["get", "status"], filter]);
  const isSel = () => ["==", ["get", "pid"], current || ""];
  const paintParcels = () => {
    if (!layersReady) return;
    map.setPaintProperty("parcel-fill", "fill-color", ["case", isSel(), matchStatus(COLOR, SEL), inFilter(), matchStatus(TINT, GREY), GREY]);
    map.setPaintProperty("parcel-fill", "fill-opacity", ["case", isSel(), 0.9, inFilter(), 0.95, 0.35]);
    map.setPaintProperty("parcel-line", "line-color", ["case", isSel(), SEL, inFilter(), matchStatus(COLOR, "#999"), "#c9d0d6"]);
    map.setPaintProperty("parcel-line", "line-width", ["case", isSel(), 3.2, 1.8]);
    map.setPaintProperty("parcel-3d", "fill-extrusion-color", ["case", isSel(), SEL, inFilter(), matchStatus(COLOR, GREY), GREY]);
  };

  const parcelGeo = () => {
    const lookup = bidToParcel();
    return { type: "FeatureCollection", features: buildings.features.filter((f) => lookup[f.properties.bid]).map((f) => {
      const p = lookup[f.properties.bid];
      return { type: "Feature", geometry: f.geometry, properties: { pid: p.id, status: p.status, name: p.name, h: f.properties.h } };
    }) };
  };

  const addLayers = () => {
    if (map.getSource("buildings")) return;
    const parcelBids = parcels.map((p) => String(p.footprint));
    const firstSymbol = (map.getStyle().layers || []).find((l) => l.type === "symbol")?.id;
    map.addSource("context", { type: "geojson", data: context });
    map.addSource("buildings", { type: "geojson", data: buildings });
    map.addSource("parcels", { type: "geojson", data: parcelGeo() });
    const notParcel = ["!", ["in", ["get", "bid"], ["literal", parcelBids]]];
    const add = (layer) => map.addLayer(layer, firstSymbol);
    add({ id: "park-fill", type: "fill", source: "context", filter: ["==", ["get", "kind"], "park"], paint: { "fill-color": "#dcefd6", "fill-opacity": 0.9 } });
    add({ id: "park-line", type: "line", source: "context", filter: ["==", ["get", "kind"], "park"], paint: { "line-color": "#a9cfa0", "line-width": 1.2 } });
    add({ id: "bldg-fill", type: "fill", source: "buildings", filter: notParcel, paint: { "fill-color": "#ffffff", "fill-opacity": 0.92, "fill-outline-color": "#b9c3cc" } });
    add({ id: "bldg-3d", type: "fill-extrusion", source: "buildings", filter: notParcel, layout: { visibility: "none" }, paint: { "fill-extrusion-color": GREY, "fill-extrusion-height": ["get", "h"], "fill-extrusion-opacity": 0.92 } });
    add({ id: "parcel-fill", type: "fill", source: "parcels", paint: { "fill-color": "#ccc" } });
    add({ id: "parcel-line", type: "line", source: "parcels", paint: { "line-color": "#999", "line-width": 1.8 } });
    add({ id: "parcel-3d", type: "fill-extrusion", source: "parcels", layout: { visibility: "none" }, paint: { "fill-extrusion-color": "#ccc", "fill-extrusion-height": ["get", "h"], "fill-extrusion-opacity": 0.96 } });
    layersReady = true;
    paintParcels();
    applyMode(mode, false);
    if (usingFallback) addFallbackLabels();
  };

  /* simple street labels when the Mapbox basemap isn't available */
  const addFallbackLabels = () => {
    context.features.forEach((f) => {
      const el = document.createElement("div");
      if (f.properties.kind === "street") {
        const [a, b] = f.geometry.coordinates;
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const ang = (Math.atan2((b[1] - a[1]) * 110900, (b[0] - a[0]) * 92225) * 180) / Math.PI;
        el.className = "map-street-label"; el.textContent = f.properties.name;
        // nudge labels away from the park so they don't sit on top of each other
        const along = f.properties.name.match(/St$|Ave$|Broadway/) ? 0.0016 : 0;
        const pos = [mid[0] + along * Math.cos((ang * Math.PI) / 180), mid[1] + along * Math.sin((ang * Math.PI) / 180)];
        new mapboxgl.Marker({ element: el, rotation: -ang > 90 || -ang < -90 ? 180 - ang : -ang, rotationAlignment: "map", pitchAlignment: "map" }).setLngLat(pos).addTo(map);
      } else if (f.properties.kind === "park") {
        el.className = "map-park-label"; el.textContent = "Pershing Square";
        const c = f.geometry.coordinates[0]; const lng = c.slice(0, 4).reduce((s, p) => s + p[0], 0) / 4, lat = c.slice(0, 4).reduce((s, p) => s + p[1], 0) / 4;
        new mapboxgl.Marker({ element: el, rotationAlignment: "map", pitchAlignment: "viewport" }).setLngLat([lng, lat]).addTo(map);
      } else if (f.properties.kind === "metro") {
        el.className = "map-metro"; el.textContent = "M"; el.title = f.properties.name;
        new mapboxgl.Marker({ element: el }).setLngLat(f.geometry.coordinates).addTo(map);
      }
    });
  };

  /* Plan ↔ 3D */
  const viewFor = (m) => ({ zoom: 16.5, pitch: 0, bearing: 0, ...(m === "3d" ? cfg.model_view : cfg.plan_view) });
  const applyMode = (m, animate = true) => {
    mode = m;
    $$("#mode-toggle button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
    if (!layersReady) return;
    const three = m === "3d";
    ["bldg-3d", "parcel-3d"].forEach((id) => map.setLayoutProperty(id, "visibility", three ? "visible" : "none"));
    map.setPaintProperty("bldg-fill", "fill-opacity", three ? 0 : 0.92);
    map.setPaintProperty("parcel-fill", "fill-opacity", three ? 0 : ["case", isSel(), 0.9, inFilter(), 0.95, 0.35]);
    map.setPaintProperty("parcel-line", "line-opacity", three ? 0 : 1);
    const v = viewFor(m);
    if (animate) map.easeTo({ pitch: v.pitch, bearing: v.bearing, duration: 1300, easing: (t) => 1 - Math.pow(1 - t, 3) });
  };
  $$("#mode-toggle button").forEach((b) => b.addEventListener("click", () => { applyMode(b.dataset.mode); saveState(); }));

  /* filters */
  $$("#filter-chips .chip").forEach((c) => c.addEventListener("click", () => {
    filter = c.dataset.filter;
    $$("#filter-chips .chip").forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
    const vis = visible();
    if (vis.length && !vis.find((p) => p.id === current)) select(vis[0].id, { center: true });
    else if (current) renderPanel(byId[current]);
    paintParcels(); if (layersReady) applyMode(mode, false);
    GU.toast(`${vis.length} storefront${vis.length === 1 ? "" : "s"} shown`, 1500);
  }));

  /* selection */
  const centerOf = (p) => {
    const f = buildings?.features.find((x) => x.properties.bid === String(p.footprint)); if (!f) return null;
    const ring = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates[0][0] : f.geometry.coordinates[0];
    const xs = ring.map((c) => c[0]), ys = ring.map((c) => c[1]);
    return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  };
  const select = (id, { open = false, center = false, animate = true } = {}) => {
    const p = byId[id]; if (!p) return;
    current = id;
    paintParcels();
    renderPanel(p, animate);
    if (center && map) {
      const c = centerOf(p);
      if (c) map.easeTo({ center: c, offset: isMobile() ? [0, -wrap.clientHeight * 0.22] : [0, 0], duration: 900, easing: (t) => 1 - Math.pow(1 - t, 3) });
    }
    if (open && isMobile()) openSheet();
    saveState();
  };

  const placeholder = () => `<div style="position:absolute;inset:0;display:grid;place-items:center;background:repeating-linear-gradient(135deg,#eef3f6 0 14px,#e4ebf0 14px 28px);color:#7a8792;text-align:center;font-size:.85rem"><div><span data-icon="main/arch-lines" style="color:#b9c7d1;width:40px;height:46px"></span><div style="margin-top:6px">Photo coming soon</div></div></div>`;

  const renderPanel = (p, animate = true) => {
    const vis = visible(), idx = vis.findIndex((x) => x.id === p.id);
    const st = STATUS[p.status] || STATUS.vacant;
    scroll.innerHTML = `
      <div class="${animate ? "panel-swap" : ""}">
        <div class="panel-photo">
          ${p.photo ? `<img src="${esc(p.photo)}" alt="Street view of ${esc(p.name)}">` : placeholder()}
          <span class="mock">DEMO DATA</span>
          <div class="panel-nav">
            <button type="button" data-step="-1" aria-label="Previous storefront">‹</button>
            <span>${idx > -1 ? idx + 1 : "–"} of ${vis.length}</span>
            <button type="button" data-step="1" aria-label="Next storefront">›</button>
          </div>
        </div>
        <div class="panel-body">
          <div class="eyebrow-row"><span class="building">${esc(p.name)}</span><span class="badge ${st.badge}">${esc(st.label)}</span></div>
          <h3>${esc(p.address)}</h3>
          <p class="owner">Owned by <a href="#" data-soon>${esc(p.owner)}</a>${p.leased_by ? ` | Leased by ${esc(p.leased_by)}` : ""}</p>
          <div class="meta-row"><span>${esc(p.phone || "")}</span><span>Updated ${esc(p.updated || "")}</span></div>
          <dl class="stats">
            <div><dt>Storefront size</dt><dd>${esc(p.size)}</dd></div>
            <div><dt>Build year</dt><dd>${esc(p.built)}</dd></div>
            <div><dt>Vacancy</dt><dd>${esc(p.vacancy)}</dd></div>
          </dl>
          <h4>Occupation History</h4>
          <div class="history-chips">${(p.history || []).map(([y, u]) => `<span><b>${esc(y)}</b>${esc(u)}</span>`).join("")}</div>
          <h4>Historical Character</h4>
          <div class="history-block" ${p.history_image ? "" : 'style="grid-template-columns:1fr"'}>
            <p style="margin:0">${esc(p.character)}</p>
            ${p.history_image ? `<img src="${esc(p.history_image)}" alt="">` : ""}
          </div>
          <div class="elig">
            <div><h4>Status &amp; Eligibility</h4><ul>${(p.eligibility || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
            <div class="inc"><h4>Incentives</h4><ul>${(p.incentives || []).map((x) => `<li><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5"/><path d="M7.5 12.5l3 3 6-6.5"/></svg>${esc(x)}</li>`).join("")}</ul></div>
          </div>
        </div>
      </div>`;
    scroll.scrollTop = 0;
    GU.applyIcons(scroll);
    $("#adopt-btn").textContent = p.status === "active" ? "Partner with this storefront" : "Adopt this storefront";
    $$("[data-step]", scroll).forEach((b) => b.addEventListener("click", () => {
      const v = visible(); if (!v.length) return;
      const i = v.findIndex((x) => x.id === current);
      select(v[(i + Number(b.dataset.step) + v.length) % v.length].id, { center: true });
    }));
  };

  /* mobile bottom sheet */
  const backdrop = $("#sheet-backdrop");
  const openSheet = () => { panel.classList.add("sheet-open"); backdrop.classList.add("show"); };
  const closeSheet = () => { panel.classList.remove("sheet-open"); backdrop.classList.remove("show"); };
  $("#sheet-close").addEventListener("click", closeSheet);
  backdrop.addEventListener("click", closeSheet);
  let sy0 = null;
  panel.addEventListener("touchstart", (e) => { if (e.target.closest(".panel-photo") || e.target.closest(".sheet-handle")) sy0 = e.touches[0].clientY; }, { passive: true });
  panel.addEventListener("touchend", (e) => { if (sy0 != null && e.changedTouches[0].clientY - sy0 > 60) closeSheet(); sy0 = null; });

  /* fullscreen */
  const fullBtn = $("#map-full");
  const setFull = (on) => {
    viewer.classList.toggle("is-full", on);
    document.documentElement.style.overflow = on ? "hidden" : "";
    fullBtn.setAttribute("aria-label", on ? "Exit full screen" : "Expand map to full screen");
    fullBtn.innerHTML = on ? '<svg viewBox="0 0 24 24"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>';
    if (map) { map.setCooperativeGestures(!on); requestAnimationFrame(() => map.resize()); }
  };
  fullBtn.addEventListener("click", () => setFull(!viewer.classList.contains("is-full")));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (viewer.classList.contains("is-full")) setFull(false); closeSheet(); } });

  /* zoom buttons */
  $$("[data-zoom]").forEach((b) => b.addEventListener("click", () => {
    if (!map) return;
    const z = b.dataset.zoom;
    if (z === "in") map.zoomIn({ duration: 400 });
    else if (z === "out") map.zoomOut({ duration: 400 });
    else { const v = viewFor(mode); map.easeTo({ center: cfg.center, ...v, duration: 1000 }); }
  }));

  /* share + adopt */
  $("#share-btn").addEventListener("click", async () => {
    const url = new URL(location.href); url.search = "?parcel=" + current; url.hash = "";
    try { await navigator.clipboard.writeText(url.href); GU.toast("Link to this storefront copied"); }
    catch { GU.toast(url.href, 5000); }
  });
  $("#adopt-btn").addEventListener("click", () => {
    saveState(); setFull(false); closeSheet();
    go({ form: "adopt", parcel: current, fromMap: true });
  });

  /* remember where you were (so coming back from a form returns you to the same spot) */
  const saveState = () => {
    const s = { id: current, mode };
    if (map) Object.assign(s, { center: map.getCenter().toArray(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() });
    sessionStorage.setItem("gu_map", JSON.stringify(s));
  };
  const loadState = () => { try { return JSON.parse(sessionStorage.getItem("gu_map")); } catch { return null; } };

  const mapMessage = (msg) => { const d = document.createElement("div"); d.className = "map-message"; d.innerHTML = msg; wrap.appendChild(d); };

  const initMap = async () => {
    if (mapReady) { map?.resize(); return; }
    mapReady = true;
    const s = loadState();
    const start = GU.params().get("parcel") || s?.id || "title-guarantee";
    if (s?.mode) mode = s.mode;
    select(byId[start] ? start : parcels[0]?.id, { animate: false });
    try {
      [cfg, buildings, context] = await Promise.all([
        GU.loadYAML("content/map/map.yml"),
        GU.loadText("content/map/buildings.geojson").then(JSON.parse),
        GU.loadText("content/map/context.geojson").then(JSON.parse),
      ]);
    } catch (e) { console.error(e); mapMessage("Couldn't load the map data in <code>content/map/</code>."); return; }
    if (!window.mapboxgl) { mapMessage("The map library didn't load."); return; }
    const token = (cfg.mapbox_token || "").trim();
    usingFallback = !token;
    mapboxgl.accessToken = token || "no-token";
    const v = viewFor(mode);
    // phones / narrow windows get touch wording ("pinch", "tap") instead of ctrl + scroll
    const touch = matchMedia("(pointer: coarse)").matches || isMobile();
    map = new mapboxgl.Map({
      container: mapEl,
      style: usingFallback ? BLANK_STYLE : cfg.style || "mapbox://styles/mapbox/light-v11",
      center: s?.center || cfg.center, zoom: s?.zoom ?? v.zoom, pitch: s?.pitch ?? v.pitch, bearing: s?.bearing ?? v.bearing,
      cooperativeGestures: true, antialias: true, minZoom: 14.5, maxZoom: 19.5, attributionControl: true,
      // replace Mapbox's built-in gesture messages with friendlier ones
      locale: {
        "ScrollZoomBlocker.CtrlMessage": touch ? "Pinch to zoom · tap a coloured storefront to see more" : "Use ctrl + scroll to zoom · click a coloured storefront to see more",
        "ScrollZoomBlocker.CmdMessage": "Use ⌘ + scroll to zoom · click a coloured storefront to see more",
        "TouchPanBlocker.Message": "Use two fingers to move the map · tap a storefront to see more",
      },
    });
    // if the Mapbox style can't load (bad token, offline…), fall back to a plain background
    let styleOk = usingFallback;
    const fallback = () => { if (styleOk) return; styleOk = true; usingFallback = true; console.warn("Mapbox basemap unavailable — using plain background"); map.setStyle(BLANK_STYLE); };
    map.on("error", (e) => { if (!map.isStyleLoaded()) fallback(); else console.warn(e?.error || e); });
    const timer = setTimeout(fallback, 9000);
    map.on("style.load", () => { if (!usingFallback) { styleOk = true; clearTimeout(timer); } addLayers(); });

    ["parcel-fill", "parcel-3d"].forEach((layer) => {
      map.on("click", layer, (e) => { if (e.originalEvent.altKey) return; const pid = e.features[0]?.properties.pid; if (pid) { select(pid, { open: true, center: isMobile() }); hideHint(); } });
      map.on("mousemove", layer, (e) => {
        map.getCanvas().style.cursor = "pointer";
        const f = e.features[0]; if (!f) return;
        tip.textContent = `${f.properties.name} · ${STATUS[f.properties.status]?.label || ""}`;
        tip.style.left = e.point.x + 14 + "px"; tip.style.top = e.point.y + 14 + "px"; tip.classList.add("show");
      });
      map.on("mouseleave", layer, () => { map.getCanvas().style.cursor = ""; tip.classList.remove("show"); });
    });
    // Alt/Option + click any building → show its footprint ID (for editing parcels.yml)
    map.on("click", (e) => {
      if (!e.originalEvent.altKey || !layersReady) return;
      const f = map.queryRenderedFeatures(e.point, { layers: ["parcel-fill", "parcel-3d", "bldg-fill", "bldg-3d"] })[0];
      if (!f) return;
      const bid = f.properties.bid || parcels.find((p) => p.id === f.properties.pid)?.footprint;
      navigator.clipboard?.writeText(String(bid)).catch(() => {});
      GU.toast(`Footprint ID ${bid} (copied) · height ${Math.round(f.properties.h)} m`, 5000);
    });
    map.on("moveend", saveState);
    map.on("dragstart", hideHint);
    hint.textContent = touch ? "Tap a coloured storefront · pinch to zoom" : "Click a coloured storefront · ctrl + scroll to zoom";
    $("#map-instruction").lastChild.textContent = touch ? " Tap a coloured storefront to see more information. Pinch or use two fingers to move the map." : " Click a coloured storefront to see more information. Drag to move, ctrl + scroll to zoom.";
    setTimeout(hideHint, 6000);
  };
  new ResizeObserver(() => map?.resize()).observe(wrap);

  /* =================================================================
     3. INTEREST FORMS
     ================================================================= */
  const picker = $("#form-picker"), formView = $("#form-view"), backMap = $("#back-to-map");
  let currentForm = null;

  /* adopt form: storefront dropdown + preview card */
  const adoptSel = $("#adopt-parcel"), adoptPrev = $("#adopt-preview");
  const order = ["vacant", "popup", "soon", "active"];
  adoptSel.innerHTML = `<option value="">Not sure yet — suggest one for me</option>` + order.map((s) => {
    const list = parcels.filter((p) => p.status === s); if (!list.length) return "";
    return `<optgroup label="${esc(STATUS[s].label)}">${list.map((p) => `<option value="${esc(p.id)}">${esc(p.address)} — ${esc(p.name)}</option>`).join("")}</optgroup>`;
  }).join("");
  const showAdoptPreview = () => {
    const p = byId[adoptSel.value];
    adoptPrev.innerHTML = p ? `<div class="parcel-mini">${p.photo ? `<img src="${esc(p.photo)}" alt="">` : ""}<div><strong>${esc(p.name)}</strong><span>${esc(p.size)} storefront · built ${esc(p.built)} · <a href="#" data-view-parcel="${esc(p.id)}">view on map</a></span></div><span class="badge ${STATUS[p.status].badge}">${esc(STATUS[p.status].label)}</span></div>` : "";
  };
  adoptSel.addEventListener("change", showAdoptPreview);
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-view-parcel]"); if (!a) return;
    e.preventDefault(); go({ tab: "viewer", parcel: a.dataset.viewParcel, openSheet: true });
  });

  /* vision form: theme pills from content/vision.yml + any picked on the Home page */
  const tagsBox = $("#vision-tags");
  const pickedOnHome = (GU.params().get("ideas") || "").split("|").map((s) => s.trim()).filter(Boolean);
  const buildTags = async (picked = []) => {
    let themes = [];
    try { themes = (await GU.loadYAML("content/vision.yml")).items.map((i) => i.pill); } catch (e) { console.error(e); }
    const all = [...new Set([...themes, ...picked])];
    tagsBox.innerHTML = all.map((t) => `<button type="button" class="pill pill--sun" aria-pressed="${picked.includes(t)}">${esc(t)}</button>`).join("");
  };
  buildTags(pickedOnHome);

  /* after a (mock) submission: remember it + offer next steps */
  document.addEventListener("gu:submitted", (e) => {
    const holder = e.target.closest("[data-form]"); if (!holder) return;
    const name = holder.dataset.form;
    sessionStorage.setItem("gu_last_form", name);
    const actions = $(".form-actions", e.detail.success);
    if (name === "vision" && sketch.count()) {
      const img = document.createElement("img"); img.src = sketch.snapshot(); img.alt = "Your sketch";
      img.style.cssText = "max-width:260px;margin:0 auto 16px;border-radius:12px;border:1px solid var(--line)";
      e.detail.success.insertBefore(img, actions);
    }
    actions.insertAdjacentHTML("beforeend", `<button type="button" class="btn" data-all-forms>See all forms</button><button type="button" class="btn" data-to-map>Explore the parcel viewer</button>`);
    $("[data-all-forms]", actions).addEventListener("click", () => go({ tab: "interest", picker: true }));
    $("[data-to-map]", actions).addEventListener("click", () => go({ tab: "viewer" }));
  });
  document.addEventListener("gu:reset", (e) => { if (e.target.closest('[data-form="vision"]')) { sketch.clear(); buildTags(); } });

  $$("[data-open-form]").forEach((b) => b.addEventListener("click", (e) => { e.preventDefault(); go({ form: b.dataset.openForm }, { scroll: false }); }));
  $("#back-to-forms").addEventListener("click", () => go({ tab: "interest", picker: true }));
  backMap.addEventListener("click", () => go({ tab: "viewer", parcel: backMap.dataset.parcel, openSheet: true }));

  /* =================================================================
     1. TABS + ROUTING
     ================================================================= */
  const tabs = { viewer: $("#tab-viewer"), interest: $("#tab-interest") };
  const panels = { viewer: $("#panel-viewer"), interest: $("#panel-interest") };
  const showTab = (name) => {
    Object.keys(tabs).forEach((k) => { tabs[k].setAttribute("aria-selected", String(k === name)); panels[k].hidden = k !== name; });
    if (name === "viewer") requestAnimationFrame(initMap);
  };
  const showPicker = () => { picker.hidden = false; formView.hidden = true; currentForm = null; };
  const openForm = (name, parcelId, fromMap) => {
    if (!$(`[data-form="${name}"]`)) return showPicker();
    picker.hidden = true; formView.hidden = false; currentForm = name;
    $$("[data-form]").forEach((f) => (f.hidden = f.dataset.form !== name));
    if (name === "adopt") { if (parcelId && byId[parcelId]) adoptSel.value = parcelId; showAdoptPreview(); }
    const p = byId[parcelId];
    backMap.hidden = !(fromMap && p);
    if (p) { backMap.dataset.parcel = p.id; $("span", backMap).textContent = `Back to ${p.address} on the map`; }
  };
  const scrollToPanel = (smooth = true) => {
    // measure from the (non-sticky) panel, minus the sticky header + tabs bar
    const vis = panels.viewer.hidden ? panels.interest : panels.viewer;
    const top = vis.getBoundingClientRect().top + scrollY - headerH() - $(".tabs").offsetHeight;
    if (Math.abs(scrollY - top) > 4) scrollTo({ top, behavior: smooth ? "smooth" : "auto" });
  };

  /* go(): change view + update the address bar (so Back/Forward work) */
  const go = (s, { push = true, scroll = true } = {}) => {
    let url = "get-involved.html";
    if (s.form) {
      showTab("interest"); openForm(s.form, s.parcel, s.fromMap);
      url += `?form=${s.form}` + (s.parcel ? `&parcel=${encodeURIComponent(s.parcel)}` : "") + (s.fromMap ? "&from=map" : "");
    } else if (s.tab === "interest") {
      showTab("interest");
      const last = sessionStorage.getItem("gu_last_form");
      if (!s.picker && last) { openForm(last); url += `?form=${last}`; } else { showPicker(); url += "?tab=interest"; }
    } else {
      showTab("viewer");
      const id = s.parcel || current;
      if (id) {
        url += `?parcel=${encodeURIComponent(id)}`;
        requestAnimationFrame(() => {
          if (s.parcel && mapReady) select(id, { animate: false });
          if (s.openSheet && isMobile()) openSheet();
        });
      }
    }
    if (push) history.pushState(s, "", url); else history.replaceState(s, "", url);
    if (scroll) scrollToPanel();
  };

  // tab clicks keep the page where it is (no scrolling)
  tabs.viewer.addEventListener("click", () => go({ tab: "viewer" }, { scroll: false }));
  tabs.interest.addEventListener("click", () => go({ tab: "interest" }, { scroll: false }));
  addEventListener("popstate", (e) => route(e.state, false));

  const route = (state, first) => {
    const q = GU.params();
    const s = state || {
      form: q.get("form") || undefined,
      tab: q.get("tab") || undefined,
      parcel: q.get("parcel") || undefined,
      fromMap: q.get("from") === "map",
      openSheet: !!q.get("parcel"),
    };
    const deep = !!(s.form || s.tab || q.get("parcel"));
    // keep any ?ideas=… from the Home page in the URL until the vision form has read it
    go(s, { push: false, scroll: first ? false : true });
    if (first && deep) setTimeout(() => scrollToPanel(false), 60);
  };
  route(null, true);

  /* =================================================================
     SKETCH WIDGET (Share your vision)
     ================================================================= */
  const sketch = (() => {
    const stage = $("#sketch-stage"), canvas = $("#sketch-canvas"), ctx = canvas.getContext("2d");
    const items = []; let tool = { type: "pen", color: "#003952" }, drawing = null;
    const icons = {};
    const loadIcon = async (name) => {
      if (icons[name]) return icons[name];
      const txt = await GU.loadText(`assets/icons/${name}.svg`);
      const m = txt.match(/viewBox="([\d.\s-]+)"/); const v = m ? m[1].trim().split(/\s+/).map(Number) : [0, 0, 1, 1];
      const img = new Image(); img.src = URL.createObjectURL(new Blob([txt], { type: "image/svg+xml" }));
      await img.decode().catch(() => {});
      return (icons[name] = { img, ratio: v[2] / v[3] });
    };
    const tinted = {};
    const tint = (ic, color, w, h) => {
      const key = ic.img.src + color + w + h; if (tinted[key]) return tinted[key];
      const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
      x.drawImage(ic.img, 0, 0, w, h); x.globalCompositeOperation = "source-in"; x.fillStyle = color; x.fillRect(0, 0, w, h);
      return (tinted[key] = c);
    };
    const size = () => {
      const r = stage.getBoundingClientRect(); if (!r.width) return;
      const dpr = Math.min(2, devicePixelRatio || 1);
      canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
      redraw();
    };
    const W = () => canvas.width, H = () => canvas.height;
    const drawItem = (it) => {
      if (it.type === "pen") {
        ctx.strokeStyle = it.color; ctx.lineWidth = it.w * W(); ctx.lineCap = ctx.lineJoin = "round"; ctx.globalAlpha = 0.85;
        ctx.beginPath(); it.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * W(), y * H()) : ctx.moveTo(x * W(), y * H())));
        if (it.pts.length === 1) ctx.lineTo(it.pts[0][0] * W() + 0.1, it.pts[0][1] * H());
        ctx.stroke(); ctx.globalAlpha = 1;
      } else if (it.ic) {
        const s = it.s * W(), w = it.ic.ratio >= 1 ? s : s * it.ic.ratio, h = it.ic.ratio >= 1 ? s / it.ic.ratio : s;
        ctx.drawImage(tint(it.ic, it.color, Math.max(1, Math.round(w)), Math.max(1, Math.round(h))), it.x * W() - w / 2, it.y * H() - h / 2);
      }
    };
    const redraw = () => { ctx.clearRect(0, 0, W(), H()); items.forEach(drawItem); $("#sketch-count").textContent = `${items.length} mark${items.length === 1 ? "" : "s"}`; };
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    canvas.addEventListener("pointerdown", async (e) => {
      e.preventDefault(); canvas.setPointerCapture(e.pointerId);
      const [x, y] = pos(e);
      if (tool.type === "pen") { drawing = { type: "pen", color: tool.color, w: 0.009, pts: [[x, y]] }; items.push(drawing); redraw(); }
      else { const ic = await loadIcon(tool.stamp); items.push({ type: "stamp", ic, color: tool.color, x, y, s: 0.085 }); redraw(); }
    });
    canvas.addEventListener("pointermove", (e) => { if (!drawing) return; drawing.pts.push(pos(e)); redraw(); });
    const stop = () => (drawing = null);
    canvas.addEventListener("pointerup", stop); canvas.addEventListener("pointercancel", stop);
    $$("#sketch .tool[data-tool]").forEach((b) => b.addEventListener("click", () => {
      $$("#sketch .tool[data-tool]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      tool = { type: b.dataset.tool, color: b.dataset.color, stamp: b.dataset.stamp };
      if (tool.stamp) loadIcon(tool.stamp);
    }));
    $('#sketch [data-action="undo"]').addEventListener("click", () => { items.pop(); redraw(); });
    $('#sketch [data-action="clear"]').addEventListener("click", () => { items.length = 0; redraw(); });
    new ResizeObserver(size).observe(stage);
    return {
      count: () => items.length,
      clear: () => { items.length = 0; redraw(); },
      snapshot: () => {
        const c = document.createElement("canvas"); c.width = W(); c.height = H(); const x = c.getContext("2d");
        x.fillStyle = "#f6faf5"; x.fillRect(0, 0, c.width, c.height);
        x.strokeStyle = "#c9d6cf"; x.lineWidth = 2; x.strokeRect(c.width * 0.085, c.height * 0.1, c.width * 0.83, c.height * 0.8);
        x.drawImage(canvas, 0, 0); return c.toDataURL("image/png");
      },
    };
  })();
})();
