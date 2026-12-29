'use strict';
// Nutrition math tests for Forge. Run: node --test tests/
// Uses only synthetic data; no personal health data.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { loadApp } = require('./harness');
const APP = path.join(__dirname, '..', 'app.js');
const fresh = (store) => loadApp(APP, store || {}).api;

test('scaled: per serving multiplies by servings, per 100 g divides grams by 100', () => {
  const a = fresh();
  assert.deepEqual({ ...a.scaled({ basis: "serving", kcal: 70, p: 6, f: 5, c: 0 }, 3) }, { kcal: 210, p: 18, f: 15, c: 0 });
  assert.deepEqual({ ...a.scaled({ basis: "100g", kcal: 375, p: 12.5, f: 7.5, c: 67.5 }, 40) }, { kcal: 150, p: 5, f: 3, c: 27 });
  const half = a.scaled({ basis: 'serving', kcal: 190, p: 7, f: 16, c: 8 }, 0.5);
  assert.equal(half.kcal, 95);
});

test('addEntry stores scaled, rounded-to-0.1 values and a readable quantity', () => {
  const a = fresh();
  const oats = a.upsertFood({ name: 'Oats', basis: '100g', kcal: 375, p: 12.5, f: 7.5, c: 67.5 });
  const e = a.addEntry(oats, 33, 'lunch', '2026-12-29');
  assert.equal(e.kcal, 123.8); assert.equal(e.qtyText, '33 g');
  const egg = a.upsertFood({ name: 'Egg', basis: 'serving', kcal: 70, p: 6, f: 5, c: 0, servingText: '1 egg' });
  const e2 = a.addEntry(egg, 2, 'breakfast', '2026-12-29');
  assert.equal(e2.kcal, 140); assert.equal(e2.qtyText, '2 × 1 egg');
});

test('daily totals sum only that day; delete removes from the total', () => {
  const a = fresh();
  const egg = a.upsertFood({ name: 'Egg', basis: 'serving', kcal: 70, p: 6, f: 5, c: 0 });
  const x = a.addEntry(egg, 3, 'breakfast', '2026-12-29');
  a.addEntry(egg, 1, 'snack', '2026-12-29');
  a.addEntry(egg, 5, 'snack', '2026-12-30');
  let t = a.foodTotals('2026-12-29');
  assert.equal(t.kcal, 280); assert.equal(t.p, 24); assert.equal(t.n, 2);
  a.S.food.entries = a.S.food.entries.filter(e => e.id !== x.id);
  t = a.foodTotals('2026-12-29');
  assert.equal(t.kcal, 70); assert.equal(t.n, 1);
  assert.equal(a.foodTotals('2026-12-30').kcal, 350);
  assert.equal(a.foodTotals('2026-12-31').n, 0);
});

test('editing an entry reads back the numbers it was logged with, even if the saved food changed later', () => {
  const a = fresh();
  const oats = a.upsertFood({ name: 'Oats', basis: '100g', kcal: 375, p: 12.5, f: 7.5, c: 67.5 });
  const e = a.addEntry(oats, 80, 'breakfast', '2026-12-29');
  Object.assign(oats, { kcal: 150, p: 5, f: 3, c: 27, basis: 'serving' }); // saved food edited later
  const per = a.perUnitFromEntry(e);
  assert.equal(per.basis, '100g'); assert.equal(per.qty, 80);
  assert.equal(per.kcal, 375); assert.equal(per.p, 12.5);
  const back = a.scaled({ basis: per.basis, kcal: per.kcal, p: per.p, f: per.f, c: per.c }, per.qty);
  assert.equal(a.r1(back.kcal), e.kcal); assert.equal(a.r1(back.p), e.p);
});

test('convertBasis converts per serving <-> per 100 g and keeps the logged amount equal', () => {
  const a = fresh();
  const per100 = a.convertBasis({ kcal: 150, p: 5, f: 3, c: 27 }, 'serving', '100g', 40);
  assert.deepEqual({ ...per100 }, { kcal: 375, p: 12.5, f: 7.5, c: 67.5 });
  const perSrv = a.convertBasis(per100, '100g', 'serving', 40);
  assert.equal(perSrv.kcal, 150);
  // 1 serving (40 g) logged as per-serving == 40 g logged as per-100 g
  assert.equal(a.scaled({ basis: 'serving', kcal: 150 }, 1).kcal, a.scaled({ basis: '100g', kcal: per100.kcal }, 40).kcal);
  assert.equal(a.convertBasis({ kcal: 1, p: 1, f: 1, c: 1 }, 'serving', '100g', null), null);
});

test('UPC/EAN normalization', () => {
  const a = fresh();
  assert.deepEqual(Array.from(a.codeVariants('049000028911')), ['049000028911', '0049000028911']);
  assert.deepEqual(Array.from(a.codeVariants('0049000028911')), ['0049000028911', '049000028911']);
  assert.deepEqual(Array.from(a.codeVariants('49000028911')), ['49000028911', '049000028911', '0049000028911']);
  // UPC-E expansion, all six compression cases (check digit preserved)
  const exp = { '01234505': '012000003455', '01234515': '012100003455', '01234525': '012200003455', '01234535': '012300000455', '01234545': '012340000055', '01234565': '012345000065', '04252614': '042100005264' };
  for (const [e, upcA] of Object.entries(exp)) {
    assert.equal(a.upcEtoA(e), upcA, e);
    assert.ok(Array.from(a.codeVariants(e)).includes(upcA));
    assert.ok(a.sameBarcode(e, upcA), `${e} ~ ${upcA}`);
  }
  assert.equal(a.upcEtoA('96385074'), null); // not number system 0/1
  assert.ok(a.sameBarcode('049000028911', '0049000028911'));
  assert.ok(a.sameBarcode('49000028911', '049000028911'));
  assert.ok(!a.sameBarcode('049000028911', '0030000010402'));
});

test('Open Food Facts mapping: kcal vs kJ, per serving vs per 100 g, missing serving macros', () => {
  const a = fresh();
  const srv = a.foodFromOFF('1', { product_name: 'Oats', brands: 'Quaker', serving_size: '0.5 cup (40 g)', serving_quantity: 40, nutriments: { 'energy-kcal_serving': 150, 'energy-kcal_100g': 375, proteins_serving: 5, fat_serving: 3, carbohydrates_serving: 27 } });
  assert.equal(srv.basis, 'serving'); assert.equal(srv.kcal, 150); assert.equal(srv.p, 5); assert.equal(srv.servingG, 40);
  const kj = a.foodFromOFF('2', { product_name: 'Bar', serving_quantity: 50, nutriments: { energy_serving: 836.8, proteins_serving: 10, fat_serving: 5, carbohydrates_serving: 20 } });
  assert.equal(kj.kcal, 200);
  const kj100 = a.foodFromOFF('3', { product_name: 'W', nutriments: { 'energy-kj_100g': 1570, proteins_100g: 12.5 } });
  assert.equal(kj100.basis, '100g'); assert.equal(kj100.kcal, 375.2);
  const only100 = a.foodFromOFF('4', { product_name: 'Z', serving_quantity: 40, nutriments: { 'energy-kcal_100g': 375, proteins_100g: 12.5, fat_100g: 7.5, carbohydrates_100g: 67.5 } });
  assert.equal(only100.basis, '100g'); assert.equal(only100.lastQty, 40);
  const missing = a.foodFromOFF('5', { product_name: 'Y', serving_quantity: 30, nutriments: { 'energy-kcal_serving': 120, 'energy-kcal_100g': 400, proteins_100g: 80, fat_100g: 5, carbohydrates_100g: 10 } });
  assert.equal(missing.p, 24); assert.equal(missing.f, 1.5); assert.equal(missing.c, 3);
  const zero = a.foodFromOFF('6', { product_name: 'Diet', nutriments: { 'energy-kcal_serving': 0, proteins_serving: 0 } });
  assert.equal(zero.kcal, 0); // 0 kcal is a real value, not missing
  const none = a.foodFromOFF('7', { product_name: 'N', nutriments: {} });
  assert.equal(none.kcal, '');
});

test('day keys are local dates, not UTC (late evening in Indianapolis stays on the same day)', () => {
  const a = fresh();
  // 2026-12-30 03:30 UTC == 2026-12-29 22:30 in America/Indianapolis (EST)
  const d = new Date(Date.UTC(2026, 11, 30, 3, 30));
  if (process.env.TZ === 'America/Indianapolis' || /GMT-0500/.test(d.toString())) assert.equal(a.iso(d), '2026-12-29');
  assert.equal(a.today(), a.iso(new Date()));
  assert.equal(a.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(a.addDays('2027-03-14', -1), '2027-03-13'); // DST starts 2027-03-14 in US
});

test('midnight rollover: Food tab showing today moves to the new day; a hand-picked day stays', () => {
  const a = fresh();
  const t = a.today();
  a.foodSeenToday = a.addDays(t, -1); a.foodDate = a.addDays(t, -1);
  assert.equal(a.rollFoodDay(), true); assert.equal(a.foodDate, t);
  a.foodSeenToday = a.addDays(t, -1); a.foodDate = a.addDays(t, -3);
  a.rollFoodDay(); assert.equal(a.foodDate, a.addDays(t, -3));
});

test('persistence: saved food log survives reload; old saves without food/cardio migrate', () => {
  const store = {};
  const a = fresh(store);
  const egg = a.upsertFood({ name: 'Egg', basis: 'serving', kcal: 70, p: 6, f: 5, c: 0 });
  a.addEntry(egg, 2, 'breakfast', '2026-12-29');
  a.save();
  const b = fresh(store);
  assert.equal(b.foodTotals('2026-12-29').kcal, 140);
  assert.equal(b.S.food.foods.length, 1);
  const old = { version: 1, targets: { kcal: 2450, protein: 200 }, sessions: [], body: [] };
  const c = fresh({ 'forge.v1': JSON.stringify(old) });
  assert.deepEqual(Array.from(c.S.food.entries), []); assert.equal(c.S.targets.protein, 200);
});

test('FORGE-FOOD paste parsing and food CSV export', () => {
  const a = fresh();
  const items = a.parseForgeFood('FORGE-FOOD: Chicken bowl | 650 kcal | 55P 20F 60C\nFORGE-FOOD: Shake | 250 | 50P, 3F, 8C | snack');
  assert.equal(items.length, 2);
  assert.equal(items[0].kcal, 650); assert.equal(items[0].p, 55);
  assert.equal(items[1].meal, 'snack'); assert.equal(items[1].p, 50);
  const egg = a.upsertFood({ name: 'Egg, large', basis: 'serving', kcal: 70, p: 6, f: 5, c: 0 });
  a.addEntry(egg, 2, 'breakfast', '2026-12-29');
  const csv = a.foodCsv().split('\n');
  assert.equal(csv[0], 'date,meal,food,qty,kcal,protein_g,fat_g,carbs_g,barcode,source');
  assert.ok(csv[1].startsWith('2026-12-29,breakfast,"Egg, large",'));
  assert.ok(csv[1].includes(',140,12,10,0,'));
  const sum = a.summary();
  assert.match(sum, /Food \(targets/);
  assert.match(sum, /140 kcal 12P/);
});
