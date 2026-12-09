/* =====================================================================
   GroundUp — shared site script (loaded on every page)
   ---------------------------------------------------------------------
   • Pulls in the shared header / newsletter / footer from /partials
   • Decorative icons:  <span class="icon" data-icon="main/arch-nested">
     (the colour comes from CSS `color`, e.g. style="color:var(--sky)")
   • Arrows:            <svg class="arrow" data-arrow></svg>
   • Mock forms:        <form data-mock-form> … pretends to submit
   • Pills:             wrap in data-single-select or data-multi-select
   • RSVP popover:      <button data-rsvp="event-id">  (ids in content/events.yml)
   • Lightbox:          <button data-lightbox="path/to/image.jpg" data-caption="…">
   You normally don't need to edit this file to change text.
   ===================================================================== */
(function () {
  "use strict";

  const GU = (window.GU = {});
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  GU.$ = $; GU.$$ = $$;

  /* ---------- small helpers ---------- */
  GU.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  GU.params = () => new URLSearchParams(location.search);
  GU.sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const cache = {};
  GU.loadText = (url) => (cache[url] ||= fetch(url, { cache: "no-cache" }).then((r) => {
    if (!r.ok) throw new Error(url + " → " + r.status);
    return r.text();
  }));
  GU.loadYAML = (url) => GU.loadText(url).then((t) => window.jsyaml.load(t));

  /* YAML turns 2027-01-17 into a Date object; this normalises either form */
  GU.isoDate = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d));
  GU.parseDate = (d) => { const [y, m, day] = GU.isoDate(d).split("-").map(Number); return new Date(y, m - 1, day); };
  GU.fmtDate = (d, opts = { month: "long", day: "numeric", year: "numeric" }) => GU.parseDate(d).toLocaleDateString("en-US", opts);

  GU.arrowSVG = (dir = "right") => {
    const rot = { right: 0, down: 90, left: 180, up: -90 }[dir] || 0;
    return `<svg class="arrow" viewBox="0 0 24 24" aria-hidden="true" style="rotate:${rot}deg"><path d="M3.5 12h14.5" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/><path d="M12.5 5.5 19 12l-6.5 6.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  };
  GU.checkSVG = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  GU.applyIcons = (root = document) => {
    $$("[data-icon]", root).forEach((el) => {
      if (el.dataset.iconDone) return;
      const url = `url("assets/icons/${el.dataset.icon}.svg")`;
      el.style.webkitMaskImage = url; el.style.maskImage = url; // set inline so the path is relative to the page
      el.classList.add("icon");
      el.dataset.iconDone = "1";
    });
    $$("svg[data-arrow]", root).forEach((el) => {
      const tmp = document.createElement("div");
      tmp.innerHTML = GU.arrowSVG(el.dataset.arrow || "right");
      const svg = tmp.firstChild; svg.setAttribute("class", el.getAttribute("class") || "arrow");
      el.replaceWith(svg);
    });
  };

  /* ---------- toast ---------- */
  let toastEl, toastTimer;
  GU.toast = (msg, ms = 2600) => {
    if (!toastEl) { toastEl = document.createElement("div"); toastEl.className = "toast"; toastEl.setAttribute("role", "status"); document.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove("show"), ms);
  };

  /* ---------- modal ---------- */
  let lastFocus;
  GU.openModal = (html, cls = "") => {
    GU.closeModal(true);
    lastFocus = document.activeElement;
    const m = document.createElement("div");
    m.className = "modal " + cls; m.id = "gu-modal";
    m.innerHTML = `<div class="modal-backdrop" data-close></div><div class="modal-panel" role="dialog" aria-modal="true"><button class="modal-close" data-close aria-label="Close">✕</button>${html}</div>`;
    document.body.appendChild(m);
    document.documentElement.style.overflow = "hidden";
    m.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) GU.closeModal(); });
    GU.applyIcons(m);
    setTimeout(() => (m.querySelector("input, select, button:not(.modal-close)") || m.querySelector(".modal-close")).focus({ preventScroll: true }), 50);
    return m;
  };
  GU.closeModal = (silent) => {
    const m = $("#gu-modal"); if (!m) return;
    m.remove(); document.documentElement.style.overflow = "";
    if (!silent && lastFocus) lastFocus.focus({ preventScroll: true });
  };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") GU.closeModal(); });

  /* ---------- lightbox ---------- */
  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-lightbox]"); if (!t) return;
    e.preventDefault();
    const src = t.dataset.lightbox || t.getAttribute("src");
    const cap = t.dataset.caption || "";
    const m = GU.openModal(`<figure style="margin:0"><img src="${GU.esc(src)}" alt="${GU.esc(cap)}">${cap ? `<figcaption>${GU.esc(cap)} · tap image to zoom</figcaption>` : ""}</figure>`, "lightbox");
    m.querySelector("img").addEventListener("click", () => m.classList.toggle("zoomed"));
  });

  /* ---------- pills (single / multi select) ---------- */
  document.addEventListener("click", (e) => {
    const pill = e.target.closest(".pill"); if (!pill) return;
    const single = pill.closest("[data-single-select]");
    const multi = pill.closest("[data-multi-select]");
    if (single) {
      const was = pill.getAttribute("aria-pressed") === "true";
      $$(".pill", single).forEach((p) => p.setAttribute("aria-pressed", "false"));
      pill.setAttribute("aria-pressed", single.hasAttribute("data-required-choice") ? "true" : String(!was));
      single.dispatchEvent(new CustomEvent("gu:pill", { bubbles: true, detail: { pill } }));
    } else if (multi) {
      pill.setAttribute("aria-pressed", String(pill.getAttribute("aria-pressed") !== "true"));
      multi.dispatchEvent(new CustomEvent("gu:pill", { bubbles: true, detail: { pill } }));
    }
  });

  /* ---------- mock forms ---------- */
  document.addEventListener("submit", async (e) => {
    const form = e.target.closest("[data-mock-form]"); if (!form) return;
    e.preventDefault();
    let firstBad = null;
    $$("[required]", form).forEach((f) => {
      const bad = !f.value.trim() || (f.type === "email" && !/^\S+@\S+\.\S+$/.test(f.value));
      f.classList.toggle("is-invalid", bad);
      if (bad && !firstBad) firstBad = f;
    });
    if (firstBad) { firstBad.focus(); GU.toast("Please fill in the highlighted field" + (firstBad.type === "email" ? " with a valid email" : "")); return; }
    const btn = form.querySelector('[type="submit"]');
    const label = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Sending…';
    await GU.sleep(1100);
    if (!form._original) form._original = label;
    const saved = document.createElement("div"); saved.hidden = true; saved.className = "form-saved";
    while (form.firstChild) saved.appendChild(form.firstChild);
    btn.disabled = false; btn.innerHTML = label;
    const ok = document.createElement("div");
    ok.className = "form-success";
    ok.innerHTML = `<div class="check">${GU.checkSVG}</div><h3>${GU.esc(form.dataset.successTitle || "Thank you!")}</h3><p>${GU.esc(form.dataset.successText || "Your submission was received. (Demo only — nothing was sent.)")}</p><div class="form-actions" style="justify-content:center"><button type="button" class="btn btn--cream" data-reset>Submit another</button></div>`;
    form.append(saved, ok);
    ok.querySelector("[data-reset]").addEventListener("click", () => {
      ok.remove(); while (saved.firstChild) form.appendChild(saved.firstChild); saved.remove();
      form.reset(); $$(".pill", form).forEach((p) => p.setAttribute("aria-pressed", "false"));
      $$(".is-invalid", form).forEach((f) => f.classList.remove("is-invalid"));
      form.dispatchEvent(new CustomEvent("gu:reset", { bubbles: true }));
    });
    form.dispatchEvent(new CustomEvent("gu:submitted", { bubbles: true, detail: { success: ok } }));
  });
  document.addEventListener("input", (e) => { if (e.target.classList?.contains("is-invalid")) e.target.classList.remove("is-invalid"); });

  /* ---------- required fields: add * to labels/placeholders + a "* = required" note ---------- */
  GU.markRequired = (root = document) => {
    $$("form", root).forEach((form) => {
      const req = $$("[required]", form); if (!req.length) return;
      req.forEach((f) => {
        const label = f.id && form.querySelector(`label[for="${f.id}"]`);
        if (label && !label.querySelector(".req")) label.insertAdjacentHTML("beforeend", ' <span class="req" aria-hidden="true">*</span>');
        if (f.placeholder && !f.placeholder.endsWith("*")) f.placeholder += " *";
      });
      if (!form.querySelector(".req-note")) {
        const note = '<p class="req-note"><span class="req">*</span> = required</p>';
        const before = form.querySelector(".form-actions, .newsletter-actions");
        before ? before.insertAdjacentHTML("beforebegin", note) : form.insertAdjacentHTML("afterbegin", note);
      }
    });
  };

  /* ---------- RSVP / add-to-calendar mock ---------- */
  GU.events = () => GU.loadYAML("content/events.yml").then((d) => {
    const all = [d.featured_session, ...(d.upcoming || [])].filter(Boolean);
    return { data: d, all, byId: Object.fromEntries(all.map((e) => [e.id, e])) };
  });
  const to12 = (t) => { if (!t) return ""; const [h, m] = String(t).split(":").map(Number); const ap = h >= 12 ? "PM" : "AM"; const hh = ((h + 11) % 12) + 1; return m ? `${hh}:${String(m).padStart(2, "0")} ${ap}` : `${hh} ${ap}`; };
  GU.timeRange = (ev) => (ev.start ? `${to12(ev.start)}–${to12(ev.end)}` : "");
  const ics = (ev) => {
    const d = GU.isoDate(ev.date).replace(/-/g, "");
    const t = (x) => String(x || "00:00").replace(":", "") + "00";
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GroundUp demo//EN", "BEGIN:VEVENT", `UID:${ev.id}@groundup.demo`, `DTSTART;TZID=America/Los_Angeles:${d}T${t(ev.start)}`, `DTEND;TZID=America/Los_Angeles:${d}T${t(ev.end)}`, `SUMMARY:${ev.title}`, `LOCATION:${ev.location || ""}`, `DESCRIPTION:${(ev.description || "").replace(/\n/g, " ")}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  };
  const miniCal = (ev) => {
    const d = GU.parseDate(ev.date); const y = d.getFullYear(), m = d.getMonth();
    const first = new Date(y, m, 1).getDay(); const days = new Date(y, m + 1, 0).getDate();
    let cells = "SMTWTFS".split("").map((c) => `<span class="dow">${c}</span>`).join("");
    for (let i = 0; i < first; i++) cells += "<span></span>";
    for (let i = 1; i <= days; i++) cells += `<span class="${i === d.getDate() ? "hit" : ""}">${i}</span>`;
    return `<div class="mini-cal" aria-hidden="true"><div class="head">${d.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</div><div class="days">${cells}</div></div>`;
  };
  GU.rsvpGoing = JSON.parse(sessionStorage.getItem("gu_rsvp") || "[]");
  GU.markRsvps = () => $$("[data-rsvp]").forEach((b) => { if (GU.rsvpGoing.includes(b.dataset.rsvp) && !b.matches(".session-card")) { b.classList.add("is-added"); b.textContent = "✓ Going"; } });
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-rsvp]"); if (!b) return;
    e.preventDefault();
    let ev;
    try { ev = (await GU.events()).byId[b.dataset.rsvp]; } catch (err) { console.error(err); }
    if (!ev) { GU.toast("Event not found in content/events.yml"); return; }
    const d = GU.parseDate(ev.date);
    const m = GU.openModal(`
      <p class="kicker">RSVP${ev.series ? " · " + GU.esc(ev.series) : ""}</p>
      <h3 style="font-size:1.6rem">${GU.esc(ev.title)}</h3>
      <div class="cal-chip"><div class="cal-date"><div class="m">${d.toLocaleDateString("en-US", { month: "short" }).toUpperCase()}</div><div class="d">${d.getDate()}</div></div>
        <div class="cal-meta"><strong>${d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</strong><span>${GU.esc(GU.timeRange(ev))} · ${GU.esc(ev.location || "")}${ev.price ? " · " + GU.esc(ev.price) : ""}</span></div></div>
      <form class="rsvp-form">
        <p class="label">Add it to</p>
        <div class="cal-options">
          <label><input type="radio" name="cal" value="Google" checked><span>Google</span></label>
          <label><input type="radio" name="cal" value="Apple"><span>Apple</span></label>
          <label><input type="radio" name="cal" value="Outlook"><span>Outlook</span></label>
        </div>
        <div class="form-grid" style="margin-bottom:16px">
          <div class="span-3"><input class="field" name="name" placeholder="Name (optional)" autocomplete="name"></div>
          <div class="span-3"><input class="field" type="email" name="email" placeholder="Email for reminders (optional)" autocomplete="email"></div>
        </div>
        <button class="btn btn--sun btn--block" type="submit">Add to my calendar</button>
      </form>`);
    m.querySelector("form").addEventListener("submit", async (se) => {
      se.preventDefault();
      const cal = se.target.cal.value;
      const btn = se.target.querySelector("button"); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Adding…';
      await GU.sleep(900);
      const url = URL.createObjectURL(new Blob([ics(ev)], { type: "text/calendar" }));
      se.target.outerHTML = `<div class="form-success" style="padding:8px 0 0">${miniCal(ev)}<h3>You're going!</h3><p>Added to your ${GU.esc(cal)} calendar. <span class="muted small">(Demo — nothing was actually added. Use the .ics file if you'd like the real thing.)</span></p>
        <div class="form-actions" style="justify-content:center"><a class="btn btn--cream" href="${url}" download="${GU.esc(ev.id)}.ics">Download .ics</a><button class="btn btn--sun" data-close>Done</button></div></div>`;
      if (!GU.rsvpGoing.includes(ev.id)) GU.rsvpGoing.push(ev.id);
      sessionStorage.setItem("gu_rsvp", JSON.stringify(GU.rsvpGoing));
      GU.markRsvps();
    });
  });

  /* ---------- rough-edge SVG filter (used by framed photos) ---------- */
  const injectFilter = () => {
    const d = document.createElement("div");
    d.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="rough"><feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="6"/></filter></svg>';
    document.body.appendChild(d.firstChild);
  };

  /* ---------- partial includes ---------- */
  const includes = () => Promise.all($$("[data-include]").map(async (slot) => {
    try {
      const html = await GU.loadText(`partials/${slot.dataset.include}.html`);
      // the header slot stays in the page as a spacer under the fixed header
      if (slot.id === "site-header") slot.innerHTML = html; else slot.outerHTML = html;
    } catch (err) {
      console.error(err);
      slot.innerHTML = '<p style="padding:20px;background:#fee;color:#900">Could not load shared section. Are you viewing through a local server? (See README.md)</p>';
    }
  }));

  const initHeader = () => {
    const header = $(".site-header"); if (!header) return;
    const page = document.body.dataset.page;
    $$(".main-nav a", header).forEach((a) => { if (a.dataset.page === page) a.setAttribute("aria-current", "page"); });
    const toggle = $(".menu-toggle", header);
    toggle?.addEventListener("click", () => {
      const open = document.body.classList.toggle("menu-open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    $$(".main-nav a", header).forEach((a) => a.addEventListener("click", () => document.body.classList.remove("menu-open")));
    const onScroll = () => header.classList.toggle("scrolled", scrollY > 8);
    addEventListener("scroll", onScroll, { passive: true }); onScroll();
  };

  const initReveal = () => {
    if (!("IntersectionObserver" in window)) { $$(".reveal").forEach((el) => el.classList.add("in")); return; }
    // fade in once, then drop the classes so the element's own hover transitions take over
    const done = (el) => setTimeout(() => el.classList.remove("reveal", "in"), 900);
    const io = new IntersectionObserver((entries) => entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); done(en.target); io.unobserve(en.target); } }), { rootMargin: "0px 0px -8% 0px" });
    GU.observeReveal = (root = document) => $$(".reveal:not(.in)", root).forEach((el) => io.observe(el));
    GU.observeReveal();
  };

  document.addEventListener("click", (e) => { if (e.target.closest("[data-soon]")) { e.preventDefault(); GU.toast("That page isn't part of this demo yet."); } });
  document.addEventListener("change", (e) => { if (e.target.matches("[data-lang]")) GU.toast(`Translations (${e.target.value}) are coming soon.`); });

  /* "Join us in person" cards fill themselves from content/events.yml */
  GU.fillSessionCards = async () => {
    const cards = $$("[data-session-card]"); if (!cards.length) return;
    try {
      const { data } = await GU.events(); const ev = data.featured_session; if (!ev) return;
      cards.forEach((c) => {
        $("[data-f=text]", c) && ($("[data-f=text]", c).textContent = ev.description);
        $("[data-f=when]", c) && ($("[data-f=when]", c).innerHTML = `${GU.esc(GU.fmtDate(ev.date, { month: "short", day: "numeric" }))} • ${GU.esc(GU.timeRange(ev))}<br>${GU.esc(ev.location)}`);
        $$("[data-rsvp]", c).forEach((b) => (b.dataset.rsvp = ev.id));
        if (c.matches("[data-rsvp]")) c.dataset.rsvp = ev.id;
      });
      GU.markRsvps();
    } catch (err) { console.error(err); }
  };

  /* ---------- boot ---------- */
  GU.ready = (async () => {
    injectFilter();
    await includes();
    GU.applyIcons();
    GU.markRequired();
    initHeader();
    initReveal();
    GU.fillSessionCards();
    GU.markRsvps();
    if (location.protocol === "file:") GU.toast("Tip: open this site through a local server (see README.md) so content files load.", 6000);
  })();
})();
