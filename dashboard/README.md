# Water Watch Dashboard (`dashboard/`)

Static Material UI web dashboard for **Water Watch: Wards 54 & 55** (City of Johannesburg), styled in light mode and deployed automatically to GitHub Pages.

## Repository layout

- `collector.py`, `data/`, and `.github/workflows/collect.yml` remain untouched at the repository root.
- `dashboard/` holds the Vite + React + Material UI app (`base: "/Water-crisis/"`).
- `.github/workflows/deploy-dashboard.yml` builds `dashboard/` and deploys `dashboard/dist` to GitHub Pages only when files inside `dashboard/` change (or when triggered manually), so daily `data/` commits do not re-trigger a site build.

## How to enable GitHub Pages

1. Commit and push `dashboard/` (including `dashboard/package-lock.json`) and `.github/workflows/deploy-dashboard.yml` to the `main` branch of `manlou-jade/Water-crisis`.
2. Open your repository on GitHub and go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. Open the **Actions** tab and run **Deploy dashboard to GitHub Pages** manually (or wait for a push that modifies `dashboard/**`).
5. Once finished, your live dashboard will be published at:
   `https://manlou-jade.github.io/Water-crisis/`

## Linking a Google Sheet

Edit `dashboard/src/config.js` and set `SHEET_URL` to your Google Sheet URL (when `SHEET_URL = ""`, the Google Sheets button in the footer is automatically hidden).

## Local development

```bash
cd dashboard
npm install
npm run dev
```
