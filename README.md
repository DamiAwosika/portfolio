# Damilola Awosika — Portfolio

Personal portfolio site for Damilola Awosika — Data Scientist & BI Analyst.
Static site: plain HTML, CSS, and vanilla JavaScript. No build step.

## Pages
- `index.html` — home (hero, about, projects, skills, experience, education, contact)
- `nba-case-study.html` — full case study for the NBA Playoffs ML platform, incl. an interactive matchup predictor and themed charts

## Structure
```
index.html              Home page
nba-case-study.html     NBA project case study
styles.css              Design system + all styles
main.js                 Theme toggle, accent picker, nav, scroll reveals
charts.js               Count-ups + calibration canvas (case study)
predictor.js            Interactive win-probability demo (case study)
assets/damilola.jpg     Portrait photo
Damilola-Awosika-Resume.pdf
```

## Run locally
It's static — just open `index.html` in a browser, or serve the folder:
```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Deploy

### Netlify (drag & drop)
Drag this folder onto https://app.netlify.com/drop — done.

### Netlify / Vercel (Git-connected, auto-deploy on push)
1. Push this folder to a GitHub repo (see below).
2. In Netlify or Vercel, "Add new site" → "Import from Git" → pick the repo.
3. Build command: *(none)* · Publish directory: `.` (repo root).
4. Every `git push` redeploys automatically.

### GitHub Pages
Push to a repo, then Settings → Pages → deploy from `main` / root.

## Push to GitHub
```bash
git init
git add .
git commit -m "Initial portfolio"
git branch -M main
git remote add origin https://github.com/DamiAwosika/portfolio.git
git push -u origin main
```

## Notes
- The interactive predictor on the case study page uses **representative team
  ratings** and runs entirely in the browser — it demonstrates the model's
  logistic approach, not live predictions. The live model powers the dashboard
  at https://nba-playoffs-mlhub.up.railway.app/
- To wire in real ratings, export a `ratings.json` from the NBA model and have
  `predictor.js` fetch it instead of using the embedded array.
