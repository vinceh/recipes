#!/usr/bin/env node
// Reads recipes/*.json and writes the site into docs/. Never touches docs/media/.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scaleAmount } from './scale.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(root, 'recipes');
const out = path.join(root, 'docs');

const LANGS = [
  { key: 'en', tag: 'en' },
  { key: 'zh', tag: 'zh-Hant' },
];

// The site's own words. Serves has no Chinese label: the value already says 人份.
const UI = {
  site: { en: 'Recipes', zh: '食譜' },
  serves: { en: 'Serves', zh: '' },
  ingredients: { en: 'Ingredients', zh: '材料' },
  steps: { en: 'Steps', zh: '做法' },
  notes: { en: 'Notes', zh: '備註' },
  // The switch names the language it switches to.
  other: { en: '中文', zh: 'English' },
  // Search wording is Provisions' own (frontend/src/locales).
  search: { en: 'search for recipes...', zh: '搜尋食譜...' },
  noRecipes: { en: 'No recipes found', zh: '找不到食譜' },
  // The portion stepper's words are Provisions' own ("3 Servings", "3 份").
  serving: { en: 'Serving', zh: '份' },
  servings: { en: 'Servings', zh: '份' },
  fewer: { en: 'Fewer servings', zh: '減少份量' },
  more: { en: 'More servings', zh: '增加份量' },
  wheel: { en: 'Food wheel', zh: '美食轉盤' },
  spin: { en: 'Spin', zh: '轉一下' },
  open: { en: 'Open recipe', zh: '看食譜' },
  close: { en: 'Close', zh: '關閉' },
  // Filter wording is Provisions' own (frontend/src/locales).
  filter: { en: 'Filter', zh: '篩選' },
  clear: { en: 'Clear', zh: '清除' },
};

// What a recipe can be tagged with, in the order the filters show them. A recipe's tags must come
// from these lists. Time is not stored: it comes from the recipe's minutes.
const TAGS = {
  cuisine: {
    name: { en: 'Cuisine', zh: '菜系' },
    values: {
      taiwanese: { en: 'Taiwanese', zh: '台式' },
      chinese: { en: 'Chinese', zh: '中式' },
      japanese: { en: 'Japanese', zh: '日式' },
      korean: { en: 'Korean', zh: '韓式' },
      vietnamese: { en: 'Vietnamese', zh: '越式' },
      indian: { en: 'Indian', zh: '印度' },
      western: { en: 'Western', zh: '西式' },
      italian: { en: 'Italian', zh: '義式' },
      mexican: { en: 'Mexican', zh: '墨西哥' },
    },
  },
  main: {
    name: { en: 'Main ingredient', zh: '主食材' },
    values: {
      pork: { en: 'Pork', zh: '豬肉' },
      chicken: { en: 'Chicken', zh: '雞肉' },
      beef: { en: 'Beef', zh: '牛肉' },
      fish: { en: 'Fish', zh: '魚' },
      seafood: { en: 'Seafood', zh: '海鮮' },
      'tofu-egg': { en: 'Tofu & egg', zh: '豆腐・蛋' },
      vegetables: { en: 'Vegetables', zh: '蔬菜' },
      beans: { en: 'Beans', zh: '豆類' },
    },
  },
  type: {
    name: { en: 'Type', zh: '類型' },
    values: {
      'rice-bowl': { en: 'Rice bowl', zh: '蓋飯' },
      'noodles-soup': { en: 'Noodles & soup', zh: '麵・湯' },
      'stir-fry': { en: 'Stir-fry', zh: '熱炒' },
      braise: { en: 'Braise', zh: '燉滷' },
      fried: { en: 'Fried', zh: '炸物' },
      curry: { en: 'Curry', zh: '咖哩' },
      baked: { en: 'Baked', zh: '焗烤' },
      side: { en: 'Side', zh: '配菜' },
      sauce: { en: 'Sauce', zh: '醬汁' },
      pizza: { en: 'Pizza', zh: '披薩' },
    },
  },
  time: {
    name: { en: 'Time', zh: '時間' },
    values: {
      'under-30': { en: 'Under 30 min', zh: '30 分鐘內' },
      '30-60': { en: '30–60 min', zh: '30–60 分鐘' },
      'over-60': { en: 'Over 1 hr', zh: '1 小時以上' },
    },
  },
};
// A recipe of exactly 30 minutes counts as 30 分鐘內, and one of exactly an hour as 30–60.
const timeTag = (minutes) => (minutes <= 30 ? 'under-30' : minutes <= 60 ? '30-60' : 'over-60');
const tagsOf = (r) => ({ cuisine: r.tags.cuisine ?? [], main: r.tags.main ?? [], type: r.tags.type ?? [], time: [timeTag(r.minutes)] });

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Runs before the page draws so the other language never shows first.
const SWITCH = `(function(){var d=document.documentElement,l;try{l=localStorage.getItem('lang')}catch(e){}
if(l!=='en'&&l!=='zh')l=/^zh/i.test(navigator.language)?'zh':'en';
function show(v){l=v;d.setAttribute('data-lang',v);d.lang=v==='zh'?'zh-Hant':'en';document.title=d.getAttribute('data-title-'+v);var q=document.getElementById('q');if(q)q.placeholder=q.ariaLabel=q.getAttribute('data-'+v)}
show(l);
document.addEventListener('click',function(e){if(e.target.closest('.switch')){show(l==='zh'?'en':'zh');try{localStorage.setItem('lang',l)}catch(e){}}})})()`;

// Fuzzy search and filters on the index: titles count most, then ingredients, then steps and notes.
// Results are re-ordered by relevance; an empty box restores the newest-first order. Filters pressed
// in one group widen the list (any of them), filters in different groups narrow it (all groups).
const SEARCH = `import Fuse from './fuse.min.mjs';
const q = document.getElementById('q');
const list = document.querySelector('.index');
const none = document.querySelector('.none');
const toggles = [...document.querySelectorAll('.toggle')];
const count = document.querySelector('.filter-open .count');
const clear = document.querySelector('.clear');
const showButton = document.querySelector('.filters .show');
// The sheet's button says how many recipes the search and filters leave.
const showText = {
  en: (n) => (n ? 'Show ' + n + (n === 1 ? ' recipe' : ' recipes') : 'No recipes found'),
  zh: (n) => (n ? '顯示 ' + n + ' 道食譜' : '找不到食譜'),
};
const items = [...list.children];
const bySlug = new Map(items.map((li) => [li.dataset.slug, li]));
const fuse = new Fuse(JSON.parse(document.getElementById('recipe-data').textContent), {
  keys: [{ name: 'title', weight: 3 }, { name: 'ingredients', weight: 2 }, { name: 'text', weight: 1 }],
  ignoreLocation: true, threshold: 0.35, useExtendedSearch: true, includeScore: true, includeMatches: true,
});
// Scores of 0.5 and worse are near-misses ("chiken" catching "thicken" in a step), so they are left out.
// Fuse scores an exact title hit and an exact ingredient hit the same, so rank first by where it matched.
const WEIGHT = { title: 3, ingredients: 2, text: 1 };
const rank = (r) => Math.max(...r.matches.map((m) => WEIGHT[m.key]));
q.placeholder = q.ariaLabel = q.getAttribute('data-' + (document.documentElement.getAttribute('data-lang') || 'en'));
function run() {
  const text = q.value.trim();
  const found = text
    ? fuse.search(text).filter((r) => r.score < 0.5).sort((x, y) => rank(y) - rank(x) || x.score - y.score).map((r) => bySlug.get(r.item.slug))
    : items;
  const on = toggles.filter((b) => b.getAttribute('aria-pressed') === 'true');
  const picked = new Map();
  for (const b of on) picked.set(b.dataset.group, [...(picked.get(b.dataset.group) ?? []), b.dataset.value]);
  const shown = found.filter((li) => [...picked].every(([group, values]) => li.dataset[group].split(' ').some((v) => values.includes(v))));
  for (const li of items) li.hidden = !shown.includes(li);
  list.append(...shown);
  none.hidden = shown.length > 0;
  count.textContent = on.length ? ' (' + on.length + ')' : '';
  clear.disabled = !on.length;
  showButton.disabled = !shown.length;
  for (const l of ['en', 'zh']) showButton.querySelector('.' + l).textContent = showText[l](shown.length);
}
q.addEventListener('input', run);
for (const b of toggles) {
  b.addEventListener('click', () => {
    b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true'));
    run();
  });
}
clear.addEventListener('click', () => {
  for (const b of toggles) b.setAttribute('aria-pressed', 'false');
  run();
});
run();`;

// The filter sheet: opened by the Filter button, closed by the cross, Escape, a press outside, or its Show button.
const FILTER_SHEET = `(function(){var sheet=document.querySelector('.filters'),outside=false;
document.querySelector('.filter-open').addEventListener('click',function(){sheet.showModal()});
sheet.querySelector('.filters-close').addEventListener('click',function(){sheet.close()});
sheet.querySelector('.show').addEventListener('click',function(){sheet.close()});
sheet.addEventListener('pointerdown',function(e){outside=e.target===sheet});
sheet.addEventListener('click',function(e){if(e.target===sheet&&outside)sheet.close()})})()`;

// Portions a reader can pick on a recipe page.
const MAX = 8;

// The stepper swaps each amount for its version at the chosen portions, worked out at build time.
const PORTIONS = `(function(){var box=document.querySelector('.portions');if(!box)return;
var n=+box.dataset.base,num=box.querySelector('.n'),minus=box.querySelector('.minus'),plus=box.querySelector('.plus');
var amts=[].slice.call(document.querySelectorAll('.amt')).map(function(e){return [e,JSON.parse(e.dataset.s)]});
function set(v){n=Math.max(1,Math.min(${MAX},v));num.textContent=n;box.classList.toggle('one',n===1);
minus.disabled=n===1;plus.disabled=n===${MAX};amts.forEach(function(a){a[0].textContent=a[1][n-1]})}
minus.addEventListener('click',function(){set(n-1)});plus.addEventListener('click',function(){set(n+1)});set(n)})()`;

function fail(file, message) {
  throw new Error(`${file}: ${message}`);
}

function check(r, file) {
  const text = (v, name) => {
    for (const { key } of LANGS) {
      if (typeof v?.[key] !== 'string' || !v[key].trim()) fail(file, `${name}.${key} must be text`);
    }
  };
  const list = (v, name, allowEmpty) => {
    for (const { key } of LANGS) {
      if (!Array.isArray(v?.[key]) || (!allowEmpty && !v[key].length)) fail(file, `${name}.${key} must be a list`);
    }
  };
  if (r.slug !== path.basename(file, '.json')) fail(file, `slug must match the file name`);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(r.slug) || r.slug === 'index') fail(file, `slug must be lowercase words joined by hyphens, and not "index"`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.added ?? '')) fail(file, `added must be a date like 2026-11-30`);
  text(r.title, 'title');
  text(r.serves, 'serves');
  if (!Number.isInteger(r.portions) || r.portions < 1 || r.portions > MAX) fail(file, `portions must be a whole number from 1 to ${MAX}: the portions the amounts are written for`);
  text(r.time, 'time');
  if (!Number.isInteger(r.minutes) || r.minutes < 1) fail(file, `minutes must be a whole number of minutes, like 15: the time filter goes by it`);
  if (typeof r.tags !== 'object' || r.tags === null || Array.isArray(r.tags)) fail(file, `tags must be an object like { "cuisine": ["taiwanese"], "main": ["pork"], "type": ["stir-fry"] }`);
  for (const [group, values] of Object.entries(r.tags)) {
    if (!TAGS[group] || group === 'time') fail(file, `tags.${group} is not a tag group; the groups are cuisine, main and type (time comes from minutes)`);
    if (!Array.isArray(values)) fail(file, `tags.${group} must be a list`);
    const known = Object.keys(TAGS[group].values);
    for (const v of values) {
      if (!known.includes(v)) fail(file, `tags.${group} has "${v}", which is not one of ${known.join(', ')}. Use one of those, or add it to TAGS in build.mjs with its English and Chinese labels`);
    }
  }
  list(r.ingredients, 'ingredients');
  for (const { key } of LANGS) {
    if (r.ingredients[key].some((g) => !Array.isArray(g?.items))) fail(file, `every group in ingredients.${key} needs an items list`);
  }
  list(r.steps, 'steps');
  list(r.notes, 'notes', true);
  if (r.source) {
    if (typeof r.source.name !== 'string' || !r.source.name.trim()) fail(file, `source.name must be text`);
    if (r.source.url && !/^https?:\/\//.test(r.source.url)) fail(file, `source.url must start with http:// or https://`);
  }
  if (r.stepImages != null) {
    if (!Array.isArray(r.stepImages) || r.stepImages.length > r.steps.en.length || r.steps.en.length !== r.steps.zh.length)
      fail(file, `stepImages must be a list with one entry per step, and both languages need the same number of steps`);
    for (const list of r.stepImages) {
      if (!Array.isArray(list)) fail(file, `each stepImages entry must be a list of pictures, [] for none`);
      for (const img of list) {
        if (!/^media\/[^/]+$/.test(img) || !fs.existsSync(path.join(out, img))) fail(file, `step picture is not in docs/: ${img}`);
      }
    }
  }
  for (const name of ['video', 'poster']) {
    if (r[name] == null) continue;
    if (!/^media\/[^/]+$/.test(r[name])) fail(file, `${name} must be a file in media/, like media/${r.slug}.mp4`);
    if (!fs.existsSync(path.join(out, r[name]))) fail(file, `${name} is not in docs/: ${r[name]}`);
  }
}

// Width and height of an mp4's picture, from its track header. Null for anything else.
function videoSize(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const end = fs.fstatSync(fd).size;
    const head = Buffer.alloc(16);
    for (let at = 0; at + 8 <= end; ) {
      fs.readSync(fd, head, 0, 16, at);
      let size = head.readUInt32BE(0);
      let skip = 8;
      if (size === 1) [size, skip] = [Number(head.readBigUInt64BE(8)), 16];
      if (size === 0) size = end - at;
      if (size < skip) return null;
      if (head.toString('latin1', 4, 8) === 'moov') {
        const moov = Buffer.alloc(size - skip);
        fs.readSync(fd, moov, 0, moov.length, at + skip);
        for (const trak of boxes(moov, 'trak')) {
          for (const tkhd of boxes(trak, 'tkhd')) {
            // A track header ends with a 3x3 matrix, then width and height as 16.16 fixed point.
            const n = tkhd.length;
            const w = tkhd.readUInt32BE(n - 8) >>> 16;
            const h = tkhd.readUInt32BE(n - 4) >>> 16;
            if (!w || !h) continue; // a sound track
            const sideways = tkhd.readInt32BE(n - 44) === 0 && tkhd.readInt32BE(n - 40) !== 0;
            return sideways ? { w: h, h: w } : { w, h };
          }
        }
        return null;
      }
      at += size;
    }
    return null;
  } finally {
    fs.closeSync(fd);
  }
}

function* boxes(buf, type) {
  for (let at = 0; at + 8 <= buf.length; ) {
    const size = buf.readUInt32BE(at);
    if (size < 8 || at + size > buf.length) return;
    if (buf.toString('latin1', at + 4, at + 8) === type) yield buf.subarray(at + 8, at + size);
    at += size;
  }
}

// One element per language; the stylesheet shows the one the reader chose.
const both = (render) => LANGS.map(({ key, tag }) => render(key, `class="${key}" lang="${tag}"`)).join(' ');
const bothIn = (cls, render) =>
  LANGS.map(({ key, tag }) => render(key, `class="${cls} ${key}" lang="${tag}"`)).join('\n');

// Browsers keep GitHub Pages files for up to 10 minutes; a changed stylesheet or script gets a new address so it is never stale.
const version = (file) => crypto.createHash('sha1').update(fs.readFileSync(path.join(root, file))).digest('hex').slice(0, 8);
const CSS_VERSION = version('style.css');
// One of the site's own words, in both languages.
const words = (w) => both((l, attrs) => `<span ${attrs}>${esc(w[l])}</span>`);

function page({ title, home, body }) {
  const site = both((l, attrs) => `<span ${attrs}>${esc(UI.site[l])}</span>`);
  return `<!doctype html>
<html lang="en" data-title-en="${esc(title.en)}" data-title-zh="${esc(title.zh)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title.en)}</title>
<script>${SWITCH}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@700&family=Libre+Baskerville:wght@400;700&family=Noto+Serif+TC:wght@400;600&family=Noto+Sans+TC:wght@300;400&display=swap">
<link rel="stylesheet" href="style.css?v=${CSS_VERSION}">
</head>
<body>
<header class="top">
${home ? `<h1>${site}</h1>` : `<a href="./">${site}</a>`}
<button class="switch" type="button">${LANGS.map(({ key }, i) => `<span class="${key}" lang="${LANGS[1 - i].tag}">${esc(UI.other[key])}</span>`).join('')}</button>
</header>
${body}
</body>
</html>
`;
}

// Time and servings, the line under a title.
function metaSpans(r, l) {
  const serves = UI.serves[l] ? `${UI.serves[l]} ${r.serves[l]}` : r.serves[l];
  return `<span>${esc(r.time[l])}</span><span>${esc(serves)}</span>`;
}

// Cuisine and type, the card's second meta line, as Provisions' cards show cuisines and diets.
// Values in one group are joined with a comma; the groups with the meta line's middle dot.
function tagSpans(r, l) {
  return ['cuisine', 'type']
    .filter((g) => r.tags[g]?.length)
    .map((g) => `<span>${esc(r.tags[g].map((v) => TAGS[g].values[v][l]).join(l === 'zh' ? '、' : ', '))}</span>`)
    .join('');
}

// One toggle per tag value at least one recipe has, a group to each kind of tag.
function filterGroups(recipes) {
  return Object.entries(TAGS)
    .map(([group, { name, values }]) => {
      const used = Object.keys(values).filter((v) => recipes.some((r) => tagsOf(r)[group].includes(v)));
      if (!used.length) return '';
      const toggles = used.map((v) => `<button class="toggle" type="button" aria-pressed="false" data-group="${group}" data-value="${v}">${words(values[v])}</button>`);
      return `<div class="fgroup" role="group" aria-labelledby="fg-${group}"><span class="sr" id="fg-${group}">${words(name)}</span>${toggles.join('')}</div>`;
    })
    .join('');
}

function indexPage(recipes) {
  const rows = recipes.map((r) => {
    const tags = tagSpans(r, 'en') ? (l) => `<span class="meta">${tagSpans(r, l)}</span>` : () => '';
    const text = both((l, attrs) => `<span ${attrs}><span class="name">${esc(r.title[l])}</span><span class="meta">${metaSpans(r, l)}</span>${tags(l)}</span>`);
    const img = r.poster ? `<img src="${esc(r.poster)}" alt="" loading="lazy">` : '<span class="blank"></span>';
    const data = Object.entries(tagsOf(r)).map(([g, v]) => ` data-${g}="${v.join(' ')}"`).join('');
    return `<li data-slug="${r.slug}"${data}><a href="${r.slug}.html">${img}${text}</a></li>`;
  });
  const filterOpen = `<button class="filter-open" type="button" aria-haspopup="dialog">${words(UI.filter)}<span class="count"></span></button>`;
  const search = `<div class="search"><input id="q" type="search" autocomplete="off" aria-label="${esc(UI.search.en)}" data-en="${esc(UI.search.en)}" data-zh="${esc(UI.search.zh)}">${filterOpen}<button class="wheel-open" type="button">${words(UI.wheel)}</button></div>`;
  const filters = `<dialog class="filters" aria-labelledby="filters-name">
<h2 class="sr" id="filters-name">${words(UI.filter)}</h2>
<div class="filters-bar"><button class="clear" type="button" disabled>${words(UI.clear)}</button><button class="filters-close" type="button" autofocus>${bothIn('sr', (l, attrs) => `<span ${attrs}>${esc(UI.close[l])}</span>`)}</button></div>
${filterGroups(recipes)}
<div class="filters-actions"><button class="show" type="button" aria-live="polite">${both((l, attrs) => `<span ${attrs}></span>`)}</button></div>
</dialog>
<script>${FILTER_SHEET}</script>`;
  // The food wheel's overlay. wheel.js fills the drum from the recipe data below.
  const wheel = `<dialog class="wheel" aria-labelledby="wheel-name">
<h2 class="sr" id="wheel-name">${words(UI.wheel)}</h2>
<button class="wheel-close" type="button">${bothIn('sr', (l, attrs) => `<span ${attrs}>${esc(UI.close[l])}</span>`)}</button>
<div class="drum" role="listbox" tabindex="0" autofocus aria-labelledby="wheel-name"></div>
<div class="wheel-actions"><button class="spin" type="button">${words(UI.spin)}</button><a class="go" href="./">${words(UI.open)}</a></div>
</dialog>`;
  const none = `<p class="none" hidden>${both((l, attrs) => `<span ${attrs}>${esc(UI.noRecipes[l])}</span>`)}</p>`;
  // Everything search looks at, both languages, so either language finds a recipe whichever is showing.
  const flat = (r, k) => LANGS.map(({ key }) => r[k][key].flatMap((x) => (typeof x === 'string' ? [x] : x.items.map((i) => i.item)))).flat();
  const data = recipes.map((r) => ({
    slug: r.slug,
    title: [r.title.en, r.title.zh],
    ingredients: flat(r, 'ingredients'),
    text: [...flat(r, 'steps'), ...flat(r, 'notes')],
  }));
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return page({
    title: UI.site,
    home: true,
    body: `${search}\n<ul class="index">\n${rows.join('\n')}\n</ul>\n${none}
<script type="application/json" id="recipe-data">${json}</script>
<script type="module">${SEARCH}</script>
${filters}
${wheel}
<script type="module" src="wheel.js?v=${version('wheel.js')}"></script>`,
  });
}

// "− 3 Servings +", as on Provisions' recipe page. One stepper for both languages.
function portions(r) {
  const word = both((l, attrs) => `<span ${attrs}><span class="many">${esc(UI.servings[l])}</span><span class="single">${esc(UI.serving[l])}</span></span>`);
  const label = (k) => both((l, attrs) => `<span ${attrs.replace('class="', 'class="sr ')}>${esc(UI[k][l])}</span>`);
  return `<div class="portions" data-base="${r.portions}">
<button type="button" class="minus"><span aria-hidden="true">−</span>${label('fewer')}</button>
<span class="count" aria-live="polite"><span class="n">${r.portions}</span> ${word}</span>
<button type="button" class="plus"><span aria-hidden="true">+</span>${label('more')}</button>
</div>`;
}

function recipePage(r) {
  const size = r.video && path.extname(r.video) === '.mp4' ? videoSize(path.join(out, r.video)) : null;

  const head = bothIn('head', (l, attrs) => {
    const meta = [metaSpans(r, l)];
    if (r.source) {
      const name = esc(r.source.name);
      meta.push(r.source.url ? `<a href="${esc(r.source.url)}">${name}</a>` : `<span>${name}</span>`);
    }
    return `<header ${attrs}>
<h1>${esc(r.title[l])}</h1>
<p class="meta">${meta.join('')}</p>
</header>`;
  });

  const media = r.video
    ? `<video controls playsinline preload="metadata" src="${esc(r.video)}"${r.poster ? ` poster="${esc(r.poster)}"` : ''}${size ? ` width="${size.w}" height="${size.h}"` : ''}></video>`
    : r.poster
      ? `<img class="photo" src="${esc(r.poster)}" alt="">`
      : '';

  const ingredients = bothIn('ingredients', (l, attrs) => {
    const groups = r.ingredients[l].map((g) => {
      const items = g.items.map((i) => {
        const all = Array.from({ length: MAX }, (_, k) => scaleAmount(i.amount, (k + 1) / r.portions, l));
        const scaled = all.some((a) => a !== i.amount) ? ` class="amt" data-s="${esc(JSON.stringify(all))}"` : '';
        return /^[\d½¼¾⅓⅔]/.test(i.amount)
          ? `<li><b${scaled}>${esc(i.amount)}</b> ${esc(i.item)}</li>`
          : `<li>${esc(i.item)}${l === 'zh' ? '，' : ', '}<span${scaled}>${esc(i.amount)}</span></li>`;
      });
      return `${g.name ? `<h3>${esc(g.name)}</h3>\n` : ''}<ul>\n${items.join('\n')}\n</ul>`;
    });
    return `<section ${attrs}>
<h2 class="sr">${esc(UI.ingredients[l])}</h2>
${groups.join('\n')}
</section>`;
  });

  const method = bothIn('method', (l, attrs) => {
    const steps = r.steps[l].map((s, i) => {
      const imgs = (r.stepImages?.[i] ?? []).map((src) => `<img src="${esc(src)}" alt="" loading="lazy">`).join('');
      return `<li>${esc(s)}${imgs}</li>`;
    });
    const notes = r.notes[l].length
      ? `\n<h2>${esc(UI.notes[l])}</h2>\n${r.notes[l].map((n) => `<p>${esc(n)}</p>`).join('\n')}`
      : '';
    return `<section ${attrs}>
<h2 class="sr">${esc(UI.steps[l])}</h2>
<ol>
${steps.join('\n')}
</ol>${notes}
</section>`;
  });

  return page({
    title: r.title,
    body: ['<main class="recipe">', media, head, portions(r), ingredients, method, '</main>', `<script>${PORTIONS}</script>`]
      .filter(Boolean)
      .join('\n'),
  });
}

const files = fs.existsSync(src) ? fs.readdirSync(src).filter((f) => f.endsWith('.json')) : [];
const recipes = files.map((f) => {
  const file = path.join('recipes', f);
  let r;
  try {
    r = JSON.parse(fs.readFileSync(path.join(src, f), 'utf8'));
  } catch (e) {
    fail(file, e.message);
  }
  check(r, file);
  return r;
});
recipes.sort((a, b) => b.added.localeCompare(a.added) || a.slug.localeCompare(b.slug));

fs.mkdirSync(out, { recursive: true });
const pages = new Map([['index.html', indexPage(recipes)]]);
for (const r of recipes) pages.set(`${r.slug}.html`, recipePage(r));

// Pages of recipes that no longer exist go; nothing else in docs/ is removed.
for (const f of fs.readdirSync(out)) {
  if (f.endsWith('.html') && !pages.has(f)) fs.rmSync(path.join(out, f));
}
for (const [name, html] of pages) fs.writeFileSync(path.join(out, name), html);
fs.copyFileSync(path.join(root, 'style.css'), path.join(out, 'style.css'));
fs.copyFileSync(path.join(root, 'vendor', 'fuse.min.mjs'), path.join(out, 'fuse.min.mjs'));
fs.copyFileSync(path.join(root, 'wheel.js'), path.join(out, 'wheel.js'));
fs.writeFileSync(path.join(out, '.nojekyll'), '');

console.log(`${recipes.length} recipes written to docs/`);
