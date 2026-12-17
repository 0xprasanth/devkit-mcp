# RepoLens website

Open [public/index.html](public/index.html) in a browser. The entire site lives in `public/`. It uses system fonts, local images and plain JavaScript. You can move that folder anywhere without installing dependencies or building the CLI.

To preview over HTTP, run this command from this directory and open [localhost:8080](http://localhost:8080).

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory public
```

## Theme

The site opens in dark mode on the first visit. Use the sun or moon button beside GitHub to switch themes. The browser saves `light` or `dark` in `localStorage` under `repolens.theme`. If storage is unavailable, the switch still works for the current page.

To check persistence, open the preview in two tabs, switch to light mode and reload. Both tabs should stay light. Remove the key and reload to check the dark default.

## Free hosting

For a dedicated GitHub Pages site, put the **contents** of `public/` at the root of a separate public repository such as `repolens-site`. Under **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, then save. See [GitHub's publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

Vercel can also serve the folder as a static site. Use the **Other** preset with no build command and point the project at the directory containing `index.html`.

## Updating the demo

The example in [site.js](public/site.js) uses a seven-file snapshot of the RepoLens package. When changing the sample, keep paths unique and include a matching entry for each import. The page calculates reverse links locally. It never reads a visitor's project.

Check the map by following `analyze.ts` to `scan.ts` and back. Search for `resolveFile`, press Enter and confirm that `imports.ts` opens. A missing name should show an empty result. Check the file selector on mobile, close the expanded view with Escape and verify both copy buttons in Quick start.
