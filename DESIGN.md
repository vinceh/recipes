# Design

## What makes a site look AI-made

Every source below was opened and checked on 2026-11-30. They agree that one
tell alone proves nothing; several together are the fingerprint.

Colour and surface

- Purple or indigo gradient, often on the headline text itself.
  https://plagio.dev/blog/signs-a-website-was-built-with-ai
  https://dev.to/alanwest/how-to-make-your-website-not-look-ai-generated-9-tells-from-slopstraps-css-3a73
- Frosted-glass panels and glows on a dark background.
  https://booplex.com/blog/how-to-tell-if-a-website-is-ai-generated
- One corner radius and one soft grey shadow on everything; cards inside cards.
  https://www.paralect.com/blog/signs-of-ai-slop-in-design
- Light grey text on white; low contrast.
  https://www.paralect.com/blog/signs-of-ai-slop-in-design

Type

- Inter (or the system font) for everything, one weight for headlines.
  https://rottoways.com/blog/ai-generated-website-looks-generic
- One word of a headline in italic serif or in a second colour.
  https://dev.to/alanwest/how-to-make-your-website-not-look-ai-generated-9-tells-from-slopstraps-css-3a73
- Monospace for small labels.
  https://www.paralect.com/blog/signs-of-ai-slop-in-design

Layout

- Centred hero: pill badge, big headline, one-line subhead, two buttons.
  https://plagio.dev/blog/signs-a-website-was-built-with-ai
- Three identical cards, each with an icon, a heading and a paragraph.
  https://rottoways.com/blog/ai-generated-website-looks-generic
- Everything centred.
  https://booplex.com/blog/how-to-tell-if-a-website-is-ai-generated
- Every section the same height; every gap filled.
  https://creatifwork.com/spot-an-ai-generated-website
  https://innovatemap.com/resource/signs-of-ai-generated-ui

Labels and decoration

- A small all-caps label (an "eyebrow") above every heading.
  https://www.paralect.com/blog/signs-of-ai-slop-in-design
- A line under every heading that repeats the heading. One studio's rule: "if a
  heading needs a line underneath explaining what it means, the heading is wrong".
  https://creatifwork.com/spot-an-ai-generated-website
- A caption that explains the control you are looking at.
  https://github.com/felipebasurto/unslop-ui
- 01 / 02 / 03 markers on things that are not a sequence.
  https://falia.co/en/insights/web-design/spot-ai-built-website/
- Emoji used as icons; an icon in a tinted square beside every item.
  https://github.com/felipebasurto/unslop-ui
- Pills, chips, badges and status dots that carry no state.
  https://innovatemap.com/resource/signs-of-ai-generated-ui
- A coloured stripe down one side of a card.
  https://innovatemap.com/resource/signs-of-ai-generated-ui
- Middle dots between bits of meta, and an arrow after link text.
  https://falia.co/en/insights/web-design/spot-ai-built-website/

Motion

- The same fade-and-slide on every section; hover lift on every card.
  https://plagio.dev/blog/signs-a-website-was-built-with-ai

Words

- Headlines that could be about any product; hype; numbers nobody can source.
  https://plagio.dev/blog/signs-a-website-was-built-with-ai
- Text that restates what the screen already shows.
  https://innovatemap.com/resource/signs-of-ai-generated-ui

The second wave. Dropping the purple and taking the next safe default is the
same mistake. The 2026 defaults are: a cream background with a serif headline
and a terracotta accent; near-black with one neon colour; a newspaper layout of
hairlines and square corners.
https://falia.co/en/insights/web-design/spot-ai-built-website/
https://github.com/SEOKLZ/ui-ux-ai-slop-fixer

## Direction

Vin, 2026-11-30: "i want a warm look … actually just use the provisions app styling". The site uses the styling of Provisions, his recipe app (`vinceh/recipe`, `frontend/src/assets/styles/variables.css` and `recipe-display.css`). The first design here, cobalt blue on white, was replaced.

- Colour: warm grey page `#e6e4e2`, dark rules `#383630`, brown text `#3e2d28`, cream behind pictures `#f5ebe0`.
- Type: Cormorant Garamond for the wordmark, Libre Baskerville for titles and recipe text, Gill Sans for time and servings. In Chinese, Noto Serif TC for recipe text and Noto Sans TC for meta. Gill Sans is the system copy on Apple devices; the font files in the Provisions repo are not shipped.
- Layout: one 600px column ruled on both sides, a sticky 60px top bar with a rule under it. The index is a two-column grid of ruled cards, picture on top, then title and time and servings. A recipe is the video (or photo), then title and meta, ingredients with the amount first in bold, a rule, and numbered steps. Below 1000px the column fills the screen; below 640px the grid is one column.

## Two languages

One language at a time, switched by one word in the top right corner: 中文
when reading English, English when reading Chinese.

- Showing both at once doubles the scrolling on a phone, and the cook reads
  one.
- Each recipe is one page at one address holding both languages. The switch
  changes what is shown in place, so a link sent to someone opens in their
  language, not the sender's.
- The choice is kept in the browser (localStorage) and applies to every page.
  With no choice made yet, a browser set to Chinese gets Chinese and any other
  gets English.
- The language is set before the page draws, so the wrong one never flashes.
- Each block carries `lang="en"` or `lang="zh-Hant"`, and the page's own
  `lang` follows the choice. 
- With scripts off, both languages show, English first.

## Search

Vin, 2026-11-30: "add search functionality that also fuzzy searches so we get relevance".

- A full-width row under the top bar on the index, as Provisions places search at phone width. Its words are Provisions' own: "search for recipes..." / "搜尋食譜...", and "No recipes found" / "找不到食譜".
- Fuse.js 7.1.0 (`vendor/fuse.min.mjs`, copied into `docs/`) matches typos and searches both languages whichever is showing.
- Results are ordered by where the match is (title, then ingredients, then steps and notes), then by closeness. Near-misses (score 0.5 or worse) are left out. An empty box restores newest first.

## Food wheel

Vin, 2026-11-30: "on the homepage create a "food wheel" button that will overlay a random recipe picker, on the phone make it kind of like the ios scroller".

- The button is the right-hand cell of the search row, on the index only: Provisions' button red (`#c25450`, hover `#a8443f`), flush to the rules, square like everything else here. "Food wheel" / "美食轉盤".
- Pressing it opens the overlay and the drum is already turning; it stops on a recipe picked at random, never the one it started on. "Spin" / "轉一下" turns it again, "Open recipe" / "看食譜" goes to the recipe in the band.
- The drum is the iOS picker: every title on a cylinder that goes all the way round, the row in the band flat and at full strength, the rows above and below turned away, shorter, smaller and fainter. The band is two rules across the panel with Provisions' cream between them. Rows are shrunk whole instead of drawn in true perspective, which slants the letters at the ends of a row.
- It follows a finger or a mouse drag and keeps its speed when let go; a mouse wheel, the arrow keys and a tap on a row move it too. It always comes to rest on a row. Enter opens the recipe.
- One type size for all rows, reduced on a narrow screen until the longest title fits.
- The overlay is Provisions' modal: its panel, its 1px border, its 40% black behind, no blur. On a phone it sits at the bottom of the screen, where the thumb is. The cross, Escape and a tap outside close it.
- With reduced motion set, nothing spins: the drum is simply on the picked recipe.
- `wheel.js`, copied into `docs/`, no library. The titles come from the recipe data the search already embeds.

## Filters

Every recipe carries `minutes` and `tags` (cuisine, main ingredient, type). The labels live in `TAGS` in `build.mjs`; the build stops on a tag that is not there. Time is worked out from `minutes`: 30 分鐘內 (30 or less), 30–60 分鐘, 1 小時以上.

- Only values some recipe has are offered, so a new tag shows up when its first recipe does.
- Values in one group widen the list (any of them); values in different groups narrow it (all groups). Filters apply on top of search, in search's order.
- A toggle is a ruled box in Gill Sans; pressed, it is filled with the text colour. Groups are told apart by a rule, not a heading: the values already say what they are. Words are Provisions' own: "Filter" / "篩選", "Clear" / "清除".
- Index cards carry a second meta line, cuisine · type, as Provisions' cards carry cuisine · diet.
- Vin, 2026-12-01, chose the Filter button over a chip row: "a but probably show many results there are with the filter". A ruled Filter button beside the food wheel's shows the count of filters on, "Filter (2)", and opens an overlay like the wheel's with Clear and the toggles. At the bottom, a red button says how many recipes the search and filters leave, "Show 7 recipes" / "顯示 7 道食譜" ("No recipes found" / "找不到食譜" when none), and closes the overlay.

## Checked against the list

Provisions brings its own ruled cards, serif text and middle dots in the meta line; those are Vin's app's look and stay. Still absent: gradients, glass, shadows, radius, pills, badges, icons, emoji, eyebrow labels, captions under headings, all caps. The only motion is the food wheel's drum and its overlay rising in, both answers to a press. "Ingredients" and "Steps" stay hidden headings for screen readers.
