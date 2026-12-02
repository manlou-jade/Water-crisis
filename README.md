# Water Watch: Wards 54 & 55

A mobile-first, static web dashboard for tracking community water-supply reports across Wards 54 and 55 in the City of Johannesburg.

## 1. Point the dashboard to your GitHub data folder

Open `src/App.tsx` and update `DATA_BASE_URL` on the top line to match your GitHub username and repository name:

```ts
export const DATA_BASE_URL =
  'https://raw.githubusercontent.com/YOUR-USERNAME/YOUR-REPO/main/data/';
```

This assumes your scheduled collector workflow commits `data/notes.csv` and `data/runs.csv` to the `main` branch.

## 2. Deploy to GitHub Pages

1. Push this project to your connected GitHub repository.
2. Add a GitHub Actions workflow file at `.github/workflows/deploy-pages.yml`:

```yaml
name: Deploy dashboard to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run build
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
      - id: deployment
        uses: actions/deploy-pages@v4
```

3. In your GitHub repository, open **Settings -> Pages**, and under **Build and deployment -> Source**, select **GitHub Actions**.
4. Once the workflow finishes, your dashboard will be live at `https://<YOUR-USERNAME>.github.io/<YOUR-REPO>/` and will refresh its CSV data every 30 minutes automatically.
