// Scales an ingredient amount, written as text ("600 g", "1 片，約 3 克", "4–5", "½ tsp"),
// to a different number of portions, rounded to what a person can measure in a kitchen.
// Words without numbers ("a pinch", "適量") are returned as they are.

const GLYPH = { '½': 1 / 2, '¼': 1 / 4, '¾': 3 / 4, '⅓': 1 / 3, '⅔': 2 / 3 };
const QTY = /(\d+(?:\.\d+)?)(?:\s?([½¼¾⅓⅔]))?|([½¼¾⅓⅔])/g;

const METRIC = /^\s*(kg|g|ml|L|克|公克|毫升|公升)(?![a-z])/;
const TBSP = /^\s*(tbsp|大匙|湯匙)/;
const TSP = /^\s*(tsp|小匙|茶匙)/;
const SMALLER = { tbsp: 'tsp', 大匙: '小匙', 湯匙: '茶匙' };
const BIGGER = { tsp: 'tbsp', 小匙: '大匙', 茶匙: '湯匙' };
const PINCH = { en: 'a pinch', zh: '少許' };

const roundTo = (v, step) => Math.round(v / step) * step;

// Whole numbers with ¼, ½ or ¾: "1½", "¾", "3".
function fraction(v) {
  const whole = Math.floor(v + 1e-9);
  const part = { 0.25: '¼', 0.5: '½', 0.75: '¾' }[Math.round((v - whole) * 4) / 4] ?? '';
  return whole ? `${whole}${part}` : part || '0';
}

// Grams and millilitres; kg and L are worked in g and ml so small amounts stay readable.
function metric(v, unit) {
  const big = unit === 'kg' || unit === 'L' || unit === '公升';
  if (big) v *= 1000;
  const step = v < 5 ? 0.5 : v < 20 ? 1 : v < 100 ? 5 : v < 1000 ? 10 : 50;
  const r = Math.max(step, roundTo(v, step));
  const text = String(Number.isInteger(r) ? r : r.toFixed(1));
  return [text, big ? { kg: 'g', L: 'ml', 公升: '毫升' }[unit] : null];
}

// Returns [text for the number, unit to use instead, or null to keep the unit].
function spoon(v, unit, isTbsp, lang) {
  if (isTbsp && v < 1) [v, unit, isTbsp] = [v * 3, SMALLER[unit], false];
  if (!isTbsp && v >= 6) return [fraction(roundTo(v / 3, 0.5)), BIGGER[unit]];
  if (!isTbsp && v < 0.125) return [PINCH[lang], ''];
  return [fraction(Math.max(0.25, roundTo(v, 0.25))), unit];
}

// Whole things: quarters below one (¼ onion), halves below two (1½ eggs), whole numbers above.
function count(v) {
  if (v < 1) return fraction(Math.max(0.25, roundTo(v, 0.25)));
  if (v < 2) return fraction(roundTo(v, 0.5));
  return String(Math.round(v));
}

// English counted words agree with the number: "1 piece", "2 pieces".
const NOUN = /^(\s*(?:small )?)(piece|slice|clove|sprig|head|portion)s?\b/;
function agree(after, text) {
  const n = text.match(/^\d+/) ? Number(text.match(/^\d+/)[0]) : 0;
  const many = n > 1 || (n === 1 && /[½¼¾]/.test(text));
  return after.replace(NOUN, (_, pre, w) => pre + w + (many ? 's' : ''));
}

export function scaleAmount(amount, factor, lang) {
  if (factor === 1) return amount;
  let out = '';
  let last = 0;
  for (const m of amount.matchAll(QTY)) {
    const v = m[3] ? GLYPH[m[3]] : Number(m[1]) + (m[2] ? GLYPH[m[2]] : 0);
    const after = amount.slice(m.index + m[0].length);
    let text;
    let skip = 0;
    let unit = null;
    if (METRIC.test(after)) {
      const u = METRIC.exec(after);
      let to;
      [text, to] = metric(v * factor, u[1]);
      if (to) [unit, skip] = [(u[0].match(/^\s*/)[0] || ' ') + to, u[0].length];
    }
    else if (TBSP.test(after) || TSP.test(after)) {
      const u = (TBSP.exec(after) || TSP.exec(after));
      [text, unit] = spoon(v * factor, u[1], TBSP.test(after), lang);
      skip = u[0].length;
      if (unit === '') {
        // Too little to measure: the whole number-and-unit becomes "a pinch".
        out += amount.slice(last, m.index) + text;
        last = m.index + m[0].length + skip;
        continue;
      }
      unit = (u[0].match(/^\s*/)[0] || ' ') + unit;
    } else text = count(v * factor);
    out += amount.slice(last, m.index) + text + (unit ?? '');
    last = m.index + m[0].length + (unit === null ? 0 : skip);
    if (lang === 'en' && unit === null) {
      // Make the noun that follows agree with the new number.
      const rest = amount.slice(last);
      const fixed = agree(rest, text);
      if (fixed !== rest) {
        const head = fixed.length - rest.length + (rest.match(NOUN)?.[0].length ?? 0);
        out += fixed.slice(0, head);
        last += rest.match(NOUN)[0].length;
      }
    }
  }
  out += amount.slice(last);
  // A range that rounds to one number ("1–1") reads as that number.
  return out.replace(/(\d+(?:\.\d+)?[½¼¾]?|[½¼¾])\s*–\s*\1(?![\d½¼¾])/g, '$1');
}
