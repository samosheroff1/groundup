/* Programs page: events list (content/events.yml), image switchers, quick-link highlighting */
(async function () {
  await GU.ready;
  const { $, $$, esc } = GU;
  const SHOW = 2; // how many events are visible before "Show all"

  /* ---------- Upcoming events ---------- */
  const list = $("#event-list"), toggle = $("#events-toggle");
  try {
    const { data } = await GU.events();
    const events = data.upcoming || [];
    list.innerHTML = events.map((ev, i) => `
      <article class="event${i >= SHOW ? " is-extra" : ""}" ${i >= SHOW ? "hidden" : ""}>
        <div><div class="icon-combo" aria-hidden="true">
          <span data-icon="${esc(ev.icon_a || "extra/flower")}" style="color:var(--${esc(ev.color_a || "sky-tint")});width:70px;height:70px;left:0;top:0"></span>
          <span data-icon="${esc(ev.icon_b || "main/arch-nested")}" style="color:var(--${esc(ev.color_b || "ink")});width:62px;height:80px;left:44px;top:26px"></span>
        </div></div>
        <div class="body">
          <p class="kicker">${esc(ev.series || "")}</p>
          <h3>${esc(ev.title)}</h3>
          <p>${esc(ev.description || "")}</p>
          <p class="meta"><span>${esc(GU.fmtDate(ev.date, { month: "short", day: "numeric", year: "numeric" }))}</span><span>${esc(GU.timeRange(ev))}</span><span>${esc(ev.location || "")}</span>${ev.price ? `<span>${esc(ev.price)}</span>` : ""}</p>
        </div>
        <button class="btn" data-rsvp="${esc(ev.id)}">RSVP</button>
      </article>`).join("");
    GU.applyIcons(list);
    GU.markRsvps();
    if (events.length <= SHOW) toggle.parentElement.hidden = true;
  } catch (e) {
    console.error(e);
    list.innerHTML = '<p>Could not load content/events.yml — check the file for a typo (see README.md).</p>';
  }
  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    $$(".event.is-extra", list).forEach((el) => (el.hidden = !open));
    toggle.setAttribute("aria-expanded", String(open));
    toggle.innerHTML = open ? `Collapse ${GU.arrowSVG("up")}` : `Show all ${GU.arrowSVG("down")}`;
    if (!open) $("#events").scrollIntoView({ behavior: "smooth" });
  });

  /* ---------- Pill → image switchers ---------- */
  $$("[data-switcher]").forEach((sw) => {
    const img = $(".switcher-media img", sw), media = $(".switcher-media", sw), cap = $(".switcher-caption", sw), expand = $(".expand-btn", sw);
    const srcFor = (pill) => (matchMedia("(max-width: 700px)").matches && pill.dataset.imgMobile) || pill.dataset.img;
    const apply = (pill, animate) => {
      const src = srcFor(pill);
      cap.textContent = pill.dataset.caption || "";
      expand.dataset.lightbox = pill.dataset.img;
      expand.dataset.caption = pill.textContent.trim();
      media.classList.toggle("diagram", pill.dataset.diagram === "true");
      if (!animate) { img.src = src; img.alt = pill.dataset.alt || ""; return; }
      img.classList.add("fading");
      const next = new Image();
      next.onload = next.onerror = () => setTimeout(() => { img.src = src; img.alt = pill.dataset.alt || ""; img.classList.remove("fading"); }, 180);
      next.src = src;
    };
    apply($('.pill[aria-pressed="true"]', sw) || $(".pill", sw), false);
    sw.addEventListener("gu:pill", (e) => apply(e.detail.pill, true));
    matchMedia("(max-width: 700px)").addEventListener("change", () => apply($('.pill[aria-pressed="true"]', sw) || $(".pill", sw), false));
  });

  /* ---------- Highlight the "See how we" link for the section in view ---------- */
  const links = $$(".see-how a");
  const targets = links.map((a) => $(a.getAttribute("href"))).filter(Boolean);
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        links.forEach((a) => {
          const on = a.getAttribute("href") === "#" + en.target.id;
          a.classList.toggle("is-active", on);
          if (on) { const box = a.parentElement; box.scrollTo({ left: a.offsetLeft - box.clientWidth / 2 + a.offsetWidth / 2, behavior: "smooth" }); }
        });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    targets.forEach((t) => io.observe(t));
  }
})();
