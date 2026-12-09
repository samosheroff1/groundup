/* Home page: "What we're up to" cards + "Share your vision" carousel.
   Text/photos come from content/blog/posts.yml and content/vision.yml */
(async function () {
  await GU.ready;
  const { $, $$, esc } = GU;

  /* ---------- Latest news ---------- */
  try {
    const posts = await GU.loadYAML("content/blog/posts.yml");
    const track = $("#news-track"), more = $(".news-more", track);
    posts.slice(0, 3).forEach((p) => {
      const a = document.createElement("a");
      a.className = "news-card reveal";
      a.href = `post.html?p=${encodeURIComponent(p.slug)}`;
      a.innerHTML = `<div class="thumb"><img src="${esc(p.image)}" alt="" loading="lazy"></div>
        <h3><span>${esc(p.title)}</span>${GU.arrowSVG()}</h3><time datetime="${GU.isoDate(p.date)}">${GU.fmtDate(p.date)}</time>`;
      track.insertBefore(a, more);
    });
    track.scrollLeft = 0;
    GU.observeReveal?.(track);
  } catch (e) { console.error(e); }

  /* ---------- Partner logos: looping carousel on phones ---------- */
  const pw = $("#partners"), ptrack = $(".partners", pw), pause = $("#partners-pause");
  ptrack.append(...$$("img", ptrack).map((img) => { const c = img.cloneNode(); c.alt = ""; c.setAttribute("aria-hidden", "true"); return c; })); // second copy makes the loop seamless
  const setPaused = (on) => { pw.classList.toggle("paused", on); pause.setAttribute("aria-pressed", String(on)); pause.setAttribute("aria-label", on ? "Play the logo carousel" : "Pause the logo carousel"); };
  pause.addEventListener("click", () => setPaused(!pw.classList.contains("paused")));
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) setPaused(true);

  /* ---------- Share your vision ---------- */
  let data;
  try { data = await GU.loadYAML("content/vision.yml"); } catch (e) { console.error(e); return; }
  if (data.heading) $("#vision-heading").textContent = data.heading;
  if (data.prompt) $("#vision-prompt").textContent = data.prompt;

  const pills = $("#vision-pills"), track = $("#vision-track"), carousel = $("#vision-carousel");
  const slides = []; // {el, pill?, label}
  let current = Math.max(0, data.items.findIndex((i) => i.start));
  let extraIdx = 0;
  let suppressClick = false;

  const makeSlide = (img, caption, label) => {
    const fig = document.createElement("figure");
    fig.className = "carousel-slide";
    fig.innerHTML = `<div class="frame"><img src="${esc(img)}" alt="${esc(caption)}" draggable="false"></div><figcaption>${label ? `<span class="tag">${esc(label)}</span>` : ""}${esc(caption)}</figcaption>`;
    track.appendChild(fig);
    const idx = slides.length;
    fig.addEventListener("click", () => { if (!suppressClick && idx !== current) go(idx); });
    return fig;
  };

  data.items.forEach((item) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "pill"; b.setAttribute("aria-pressed", "false"); b.textContent = item.pill;
    pills.appendChild(b);
    const el = makeSlide(item.image, item.caption);
    slides.push({ el, pill: b, label: item.pill });
  });

  // "Add your own" input
  const add = document.createElement("form");
  add.className = "add-own";
  add.innerHTML = `<label class="visually-hidden" for="own-idea">Add your own idea</label><input id="own-idea" placeholder="Add your own" maxlength="28" autocomplete="off"><button type="submit" aria-label="Add idea">+</button>`;
  pills.appendChild(add);
  add.addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("input", add), txt = input.value.trim();
    if (!txt) { input.focus(); return; }
    const extras = data.extras?.length ? data.extras : data.items;
    const ex = extras[extraIdx++ % extras.length];
    const b = document.createElement("button");
    b.type = "button"; b.className = "pill"; b.setAttribute("aria-pressed", "true"); b.textContent = txt;
    pills.insertBefore(b, add);
    const el = makeSlide(ex.image, ex.caption, `Your idea: ${txt}`);
    slides.push({ el, pill: b, label: txt });
    input.value = "";
    go(slides.length - 1); updatePicked();
    GU.toast(`Added “${txt}” to your vision`);
  });

  /* circular layout: every slide is placed relative to the current one */
  const layout = () => {
    const s = slides[current]?.el; if (!s) return;
    const n = slides.length, gap = innerWidth > 760 ? 40 : 18, w = s.offsetWidth, cw = carousel.offsetWidth;
    const lead = cw > 900 ? cw * 0.29 : (cw - w) / 2;
    track.style.height = s.offsetHeight + "px";
    slides.forEach((sl, i) => {
      let off = i - current;
      if (off > n / 2) off -= n; if (off < -n / 2) off += n;
      const far = Math.abs(off) > 2;
      sl.el.style.transform = `translateX(${lead + off * (w + gap)}px)`;
      sl.el.style.visibility = far ? "hidden" : "visible";
      sl.el.classList.toggle("is-current", off === 0);
      sl.el.setAttribute("aria-hidden", String(off !== 0));
    });
  };
  const go = (i) => { current = (i + slides.length) % slides.length; layout(); };
  addEventListener("resize", layout);
  layout();

  const pickedList = () => slides.filter((s) => s.pill?.getAttribute("aria-pressed") === "true").map((s) => s.label);
  // "You picked: a, b, c" — or "You picked 3 options" when the list won't fit on one line
  const updatePicked = () => {
    const el = $("#vision-picked"); if (!el) return;
    const picked = pickedList();
    if (!picked.length) { el.textContent = "Pick a few ideas above"; return; }
    el.textContent = `You picked: ${picked.join(", ")}`;
    if (el.scrollWidth > el.clientWidth + 1) el.textContent = `You picked ${picked.length} option${picked.length === 1 ? "" : "s"}`;
  };
  updatePicked();
  addEventListener("resize", updatePicked);

  /* Submit → short thank-you in the same bar, with a "Do it again" button */
  const box = $("#vision-submit-box"), boxHTML = box.innerHTML;
  const bindSubmit = () => $("#vision-submit").addEventListener("click", async () => {
    const picked = pickedList();
    if (!picked.length) { GU.toast("Pick at least one idea first"); return; }
    const btn = $("#vision-submit"); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Sending…';
    await GU.sleep(800);
    box.innerHTML = `<p class="thanks" role="status"><span class="check">${GU.checkSVG}</span><span>Thanks! Your vision was shared. <span class="muted small">(Demo)</span></span></p>
      <button class="btn" type="button" id="vision-again">Do it again</button>`;
    $("#vision-again").addEventListener("click", () => {
      $$(".pill", pills).forEach((p) => p.setAttribute("aria-pressed", "false"));
      box.innerHTML = boxHTML; GU.applyIcons(box); bindSubmit(); updatePicked();
      $("#vision-heading").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
  bindSubmit();

  pills.addEventListener("gu:pill", (e) => {
    const i = slides.findIndex((s) => s.pill === e.detail.pill);
    if (i > -1 && e.detail.pill.getAttribute("aria-pressed") === "true") go(i);
    updatePicked();
  });
  $$(".carousel-nav button", carousel).forEach((b) => b.addEventListener("click", () => go(current + Number(b.dataset.dir))));

  // swipe
  let sx = null, sy = null;
  track.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; });
  track.addEventListener("pointerup", (e) => {
    if (sx == null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { suppressClick = true; setTimeout(() => (suppressClick = false), 60); go(current + (dx < 0 ? 1 : -1)); }
  });
  carousel.tabIndex = 0;
  carousel.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") go(current + 1); if (e.key === "ArrowLeft") go(current - 1); });
})();
