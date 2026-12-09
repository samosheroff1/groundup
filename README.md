# GroundUp website

A static website (plain HTML, CSS and JavaScript — no build step) for GroundUp, the speculative Pershing Square / Biddy Mason stewardship organization.

---

## 1. Preview it on your computer (localhost)

The pages load shared sections and content files with JavaScript, so they need a local web server. Double-clicking `index.html` will **not** work properly.

**Windows (PowerShell or Command Prompt):**

```powershell
cd "C:\Users\samos\Documents\Harvard\Year 2\Studio\00_Final\4_Figma\Claude Studio Website\website"
python -m http.server 8000
```

If `python` isn't recognised, try `py -m http.server 8000`.

Then open **http://localhost:8000** in your browser. Leave the terminal window open while you work, and press `Ctrl + C` in it to stop the server.

**After you edit a file:** save it, then refresh the browser. If a change doesn't show up, do a hard refresh with `Ctrl + Shift + R`.

**Checking mobile:** in Chrome or Edge, press `F12`, then `Ctrl + Shift + M` to toggle the device toolbar, and pick a phone size.

*Alternative:* in VS Code, the "Live Server" extension does the same thing and reloads the page automatically when you save.

---

## 2. Where to edit things

| I want to change… | Edit this file |
|---|---|
| Text on a page (headings, paragraphs, buttons) | The page's `.html` file: `index.html`, `about.html`, `programs.html`, `blog.html`, `get-involved.html`. Each section is labelled with a `<!-- ===== SECTION ===== -->` comment. |
| Menu links (top of every page) | `partials/header.html` |
| Footer (bottom of every page) | `partials/footer.html` |
| Newsletter sign-up box ("Stay in touch") | `partials/newsletter.html` |
| "Want to get involved?" band (About, Programs, blog posts) | `partials/get-involved.html` |
| Events, the RSVP popover, and the "Join us in-person" cards | `content/events.yml` |
| Blog post list (also feeds "What we're up to" on Home) | `content/blog/posts.yml` |
| Blog post text | `content/blog/<post-name>.md` (Markdown) |
| "Share your vision" pills, photos and captions on Home | `content/vision.yml` |
| Parcel viewer storefronts (details, status, which building) | `content/parcels.yml` |
| Parcel viewer map settings (Mapbox token, style, starting view) | `content/map/map.yml` |
| Colours, spacing and fonts | `css/styles.css` (colour tokens are at the top, under `:root`) |
| Which icon goes where | Find `data-icon="…"` in the HTML. Open **http://localhost:8000/icons.html** for a cheat sheet of every icon name and colour token. |

### Editing tips

- **Page titles:** every inner page starts with the same block (`<section class="page-hero">` with a `kicker-row`, `h1` and `lead`), so titles always sit in the same spot. Copy that block for new pages.
- **HTML:** change only the words between tags, e.g. `<p>change this text</p>`. Avoid deleting the `<` `>` brackets or `class="…"` attributes.
- **YAML (`.yml`):** indentation matters. Use spaces, not tabs, and keep items lined up with their neighbours. Put any text containing a colon (`:`) inside "quotes". If a section suddenly goes blank, there's probably a typo. Press `F12` and the Console tab will usually say which file and line.
- **Markdown (`.md`):** `## Heading`, `**bold**`, `*italic*`, `- list item`, `> quote`, `[link text](page.html)`.
- **Adding a blog post:** copy a block in `content/blog/posts.yml`, give it a new `slug` (lowercase-with-dashes), then create `content/blog/<that-slug>.md`. Newest posts go at the top.
- **Swapping an image:** put the new file in the right page folder under `assets/images/`, then update the path in the HTML or `.yml` file. Keep image files under about 2,000 px wide.

---

## 3. Folder structure

```
website/
├── index.html            Home
├── about.html            About us
├── programs.html         Programs
├── blog.html             Blog list
├── post.html             A single blog post (post.html?p=<slug>)
├── get-involved.html     Parcel viewer + Submit your interest forms
├── icons.html            Icon cheat sheet (not linked from the site)
├── partials/             Header, footer, newsletter, "Want to get involved?" (shared)
├── content/              Editable text and data (YAML + Markdown)
│   ├── blog/
│   └── map/              Map settings + building footprints / park outline (GeoJSON)
├── css/styles.css        All styling
├── js/
│   ├── site.js           Shared behaviour (menu, forms, RSVP, lightbox…)
│   ├── home.js  about.js  programs.js  get-involved.js
│   └── vendor/           Third-party libraries (Markdown, YAML, Mapbox GL)
├── fonts/                DM Sans + Caveat (served locally)
└── assets/
    ├── icons/main/       Primary icons (use these most)
    ├── icons/extra/      Secondary flourish icons
    └── images/
        ├── 0_shared/         Logos + the "Want to get involved?" photo
        ├── 1_home/           Hero, mission photo, history/ (vision carousel), partners/
        ├── 2_about/          Hero, axon, story, roadmap strip, get-involved photo
        ├── 3_programs/       Renderings + storefront diagram
        ├── 4_blog/           Blog post images
        └── 5_get-involved/   parcels/ (parcel viewer photos)
```

The large original renderings (around 35 MB each) were resized to 2,000 px wide JPGs for the web. Your originals in `../assets/` are untouched.

---

## 4. How the interactive parts work (demo behaviour)

- **Forms** pretend to submit: a short "Sending…" state, then a thank-you message. Nothing is actually sent.
- **RSVP** opens an add-to-calendar popover. It's a mock, but it offers a real `.ics` file download.
- **Get Involved CTAs** link to `get-involved.html?tab=interest`, or straight to a form with `?form=adopt`, `?form=host` or `?form=vision`.
- **Submit your interest:** first-time visitors see the form picker. Once someone has submitted a form, the tab reopens that form, with a "See all forms" back button.
- **Parcel viewer:** a Mapbox map with real LA County building footprints and heights (`content/map/buildings.geojson`, made from your `BuildingFootprintsDowntown` shapefile).
  - **Plan / 3D** switches between a flat plan and extruded 3D buildings.
  - Click a coloured storefront to see its details. Hold **Alt** (Option on Mac) and click any building to get its footprint ID for `parcels.yml`.
  - To keep the page scrollable, the map uses two fingers to pan on phones and Ctrl + scroll to zoom on desktop. Full-screen mode removes that.
  - "Adopt this storefront" opens the adopt form pre-filled; "Back to … on the map" returns you to the same spot, zoom and view.
  - If the Mapbox basemap can't load (no internet, bad token), the map falls back to a plain background with the footprints.
  - Owners, vacancy and history in `parcels.yml` are mock data.
- **About → Roadmap** shows as one timeline on wide screens. When it doesn't fit, it becomes a sideways strip: swipe it, drag it with the mouse, or tap "Tap or swipe to see more". Vertical thumb scrolling still scrolls the page.

---

## 5. Later: publishing on GitHub Pages

This `website` folder is set up to become the root of a GitHub repository. It already includes a `.nojekyll` file, and a `.gitignore` that keeps your `.venv` and `.vscode` folders out of the repo.

**Mapbox token:** public tokens (starting `pk.`) are designed to sit in web pages. Once the site has its GitHub address, add that address under the token's "URL restrictions" at account.mapbox.com so only your site can use it. There's no build step: GitHub Pages can serve these files as they are. We'll go through the steps together later.

One thing to know: GitHub Pages is **case-sensitive**, and Windows isn't. `Photo.JPG` and `photo.jpg` are the same file on your laptop but different files online. Keep file and folder names lowercase with dashes (as they are now) to avoid broken images after publishing.
