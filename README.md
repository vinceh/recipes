# Recipes

To add a recipe, copy a file in `recipes/` to `recipes/<slug>.json` and fill in both languages. A video and its poster go in `docs/media/`; set `video` and `poster` to `null` if there is none.

Then run `node build.mjs`, which rewrites the pages in `docs/` (GitHub Pages serves that folder). The look is in `style.css`; why it looks that way is in `DESIGN.md`.
