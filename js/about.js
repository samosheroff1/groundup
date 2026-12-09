/* About page: values accordion, axon labels, roadmap timeline (+ mobile scroll-jack) */
(async function () {
  await GU.ready;
  const { $, $$ } = GU;

  /* ---------- Values: the whole tile opens / closes ---------- */
  $$(".value").forEach((card) => {
    const btn = $(".value-toggle", card);
    const toggle = () => {
      const open = card.classList.toggle("open");
      btn.setAttribute("aria-expanded", String(open));
      btn.lastChild.textContent = open ? " Show less" : " See what this looks like";
    };
    card.addEventListener("click", (e) => { if (!e.target.closest("a")) toggle(); });
  });

  /* ---------- Axon: neighborhood labels ---------- */
  const axon = $("#axon"), tip = $("#axon-tip");
  let tipFor = null;
  const showTip = (b) => {
    tipFor = b;
    tip.innerHTML = `<strong>${GU.esc(b.dataset.title)}</strong>${GU.esc(b.dataset.text)}`;
    const ar = axon.getBoundingClientRect(), br = b.getBoundingClientRect();
    const tw = Math.min(240, ar.width - 20);
    tip.style.maxWidth = tw + "px";
    let left = br.left - ar.left + br.width / 2 - tw / 2;
    left = Math.max(10, Math.min(ar.width - tw - 10, left));
    const below = br.top - ar.top < ar.height / 2;
    tip.style.left = left + "px";
    tip.style.top = below ? br.bottom - ar.top + 8 + "px" : "auto";
    tip.style.bottom = below ? "auto" : ar.bottom - br.top + 8 + "px";
    tip.classList.add("show");
  };
  const hideTip = () => { tip.classList.remove("show"); tipFor = null; };
  $$(".axon-hotspots button").forEach((b) => {
    b.addEventListener("mouseenter", () => matchMedia("(hover:hover)").matches && showTip(b));
    b.addEventListener("mouseleave", () => matchMedia("(hover:hover)").matches && hideTip());
    b.addEventListener("click", (e) => { e.stopPropagation(); tipFor === b ? hideTip() : showTip(b); });
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".axon-hotspots")) hideTip(); });

  /* ---------- Roadmap ----------
     Wide screens: one timeline. Narrower: a sideways strip you can swipe,
     drag (mouse) or move with the "Tap or swipe to see more" button. */
  const section = $("#roadmap"), strip = $("#roadmap-strip-scroll"), track = $("#roadmap-track"), img = $(".roadmap-strip", track), bar = $("#roadmap-bar"), more = $("#roadmap-more");
  const milestones = $$(".milestone", track);
  const setStrip = () => track.style.setProperty("--sh", (img.offsetHeight || 160) + "px");
  const revealVisible = () => {
    milestones.forEach((m) => { const r = m.getBoundingClientRect(); if (r.left < innerWidth * 0.95 && r.top < innerHeight * 0.95) m.classList.add("on"); });
  };
  const atEnd = () => strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 8;
  const updateMore = () => {
    const max = strip.scrollWidth - strip.clientWidth;
    bar.style.width = (max > 0 ? (strip.scrollLeft / max) * 100 : 0) + "%";
    more.innerHTML = atEnd() ? `${GU.arrowSVG("left")} Back to the start` : `Tap or swipe to see more ${GU.arrowSVG()}`;
    revealVisible();
  };
  const layout = () => {
    section.classList.remove("is-scroll");
    setStrip();
    if (track.scrollWidth > strip.clientWidth + 4 || innerWidth < 1100) { section.classList.add("is-scroll"); setStrip(); updateMore(); }
    revealVisible();
  };
  more.addEventListener("click", () => {
    strip.scrollTo({ left: atEnd() ? 0 : strip.scrollLeft + strip.clientWidth * 0.8, behavior: "smooth" });
  });
  strip.addEventListener("scroll", updateMore, { passive: true });
  // mouse drag (touch already scrolls natively, and vertical thumb swipes keep scrolling the page)
  let drag = null;
  strip.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse" || !section.classList.contains("is-scroll")) return; drag = { x: e.clientX, left: strip.scrollLeft }; strip.classList.add("dragging"); });
  addEventListener("pointermove", (e) => { if (drag) strip.scrollLeft = drag.left - (e.clientX - drag.x); });
  addEventListener("pointerup", () => { drag = null; strip.classList.remove("dragging"); });
  addEventListener("scroll", revealVisible, { passive: true });
  let t; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(layout, 120); });
  if (img.complete) layout(); else img.addEventListener("load", layout);
  layout();
})();
