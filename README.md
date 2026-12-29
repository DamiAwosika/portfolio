# Damilola Awosika: portfolio

My data science portfolio, live at https://damiawosika.netlify.app/. Plain HTML, CSS and
JavaScript modules, with no build step. The 3D scenes use three.js, and the motion uses GSAP.

## Pages
- `index.html`: home. One WebGL scene sits behind the page and changes shape as you scroll.
- `nba-case-study.html`: NBA Playoffs Prescriptive Analytics Platform, with an Elo landscape and a matchup predictor.
- `nba-style-case-study.html`: Style Archetypes and Matchup Effects in the NBA, with a 3D style map and a matchup wheel.
- `lead-generator-case-study.html`: Prescriptive Lead Generator, with a 3D map of New York City and a qualification funnel.

## Structure
```
styles.css      Design tokens and all styles
js/
  site.js       Every page: navigation, reveals, count-ups, loads 3D code when needed
  support.js    Small shared helpers
  gl.js         WebGL stage, honeycomb cell shader, bloom, labels
  shapes.js     Turns the data files into 3D arrangements
  home.js       The scroll-driven home scene
  viewer.js     Orbitable viewer used by the case studies
  elo.js        Elo landscape and matchup predictor
  style-map.js  Style map
  wheel.js      Archetype wheel
  city.js       New York City map
  funnel.js     Qualification funnel
data/           JSON exports the visuals draw from
vendor/         three.js, OrbitControls, GSAP, ScrollTrigger (unmodified)
assets/         Images
```

The project shapes are drawn from small summaries in `data/`; the lead map holds relative levels, not counts. The plain honeycomb is decorative. Every page
also works without WebGL, without JavaScript and with reduced motion turned on.

## Run locally
JavaScript modules don't load from `file://`, so use a local server from this folder:
```bash
python -m http.server 8000 --bind 127.0.0.1
```
Then open http://127.0.0.1:8000. Keep `--bind 127.0.0.1`. Without it, everything in this folder is
visible to other devices on the network, including the project folders and their `.env` files.

## Deploy
Netlify publishes the root of this repository, so **every committed file is public**. The project
folders and their `.env` files sit in this directory as source material and must never be committed or
uploaded; `.gitignore` excludes the folders.
Stage changed files by name and check `git status` before each commit.

Images and `vendor/` files are cached for a year, so give a changed file a new name. The images named
`scene-*.webp` are stills of the 3D views, shown when WebGL is unavailable.
