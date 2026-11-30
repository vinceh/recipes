// node --test: every amount of every recipe, at 1 to 8 portions, must be something a person can measure.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { scaleAmount } from './scale.mjs';

const dir = new URL('./recipes/', import.meta.url);
const recipes = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')));

test('scaled amounts are kitchen numbers', () => {
  for (const r of recipes) {
    assert.ok(Number.isInteger(r.portions) && r.portions >= 1 && r.portions <= 8, `${r.slug}: portions must be 1–8`);
    for (const lang of ['en', 'zh']) {
      for (const g of r.ingredients[lang]) {
        for (const { item, amount } of g.items) {
          for (let n = 1; n <= 8; n++) {
            const out = scaleAmount(amount, n / r.portions, lang);
            const where = `${r.slug} ${lang} ${item} at ${n}: "${out}"`;
            assert.doesNotMatch(out, /\d\.\d{2,}/, `${where} has a long decimal`);
            assert.doesNotMatch(out, /(^|\D)0(?![.\d])/, `${where} has a zero`);
            assert.doesNotMatch(out, /\d(g|ml|克|毫升)(?![a-z])/, `${where} lost the space before its unit`);
          }
          assert.equal(scaleAmount(amount, 1, lang), amount, `${r.slug} ${item}: the original portions keep the original words`);
        }
      }
    }
  }
});

test('examples', () => {
  assert.equal(scaleAmount('¼ tsp', 1 / 4, 'en'), 'a pinch');
  assert.equal(scaleAmount('1 tbsp', 1 / 6, 'en'), '½ tsp');
  assert.equal(scaleAmount('2 tsp', 4, 'en'), '2½ tbsp');
  assert.equal(scaleAmount('1 kg', 1 / 6, 'en'), '170 g');
  assert.equal(scaleAmount('4–5', 1 / 2, 'en'), '2–3');
  assert.equal(scaleAmount('1 piece, about 3 g', 2, 'en'), '2 pieces, about 6 g');
  assert.equal(scaleAmount('½ 棵，約 600 克', 1 / 2, 'zh'), '¼ 棵，約 300 克');
});
