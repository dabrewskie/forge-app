
// Loads the pure nutrition functions from app.js into a vm with minimal stubs.
const fs = require('fs'), vm = require('vm');
function loadApp(path, store = {}) {
  const src = fs.readFileSync(path, 'utf8');
  const ls = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  const el = () => ({ classList: { add(){}, remove(){}, toggle(){}, contains(){ return false; } }, addEventListener(){}, querySelector(){ return null; }, querySelectorAll(){ return []; }, style: {}, setAttribute(){}, appendChild(){}, innerHTML: '', textContent: '' });
  const ctx = {
    console, localStorage: ls, navigator: {}, location: { hash: '', protocol: 'https:', pathname: '/', search: '' },
    document: { querySelector: () => el(), querySelectorAll: () => [], createElement: () => el(), addEventListener(){}, body: el(), head: el(), documentElement: { dataset: {} } },
    window: { addEventListener(){}, matchMedia: () => ({ matches: false }) },
    history: { replaceState(){} }, setTimeout, clearTimeout, fetch, AbortController, URL, Blob, File,
  };
  vm.createContext(ctx);
  vm.runInContext(src + '\n;globalThis.__x = { get S(){return S}, set S(v){S=v}, scaled, addEntry, foodTotals, upsertFood, codeVariants, upcEtoA, foodFromOFF, lookupBarcode, fetchOFF, parseForgeFood, foodCsv, summary,  migrate, blank, today, iso, addDays, r1, foodOn,  get foodDate(){return foodDate}, set foodDate(v){foodDate=v}, save };', ctx);
  const opt = vm.runInContext('(() => { try { return { rollFoodDay, perUnitFromEntry, convertBasis, sameBarcode, entryBasis, get foodSeenToday(){return foodSeenToday}, set foodSeenToday(v){foodSeenToday=v} }; } catch (e) { return {}; } })()', ctx);
  Object.defineProperties(ctx.__x, Object.getOwnPropertyDescriptors(opt));
  return { api: ctx.__x, store };
}
module.exports = { loadApp };
