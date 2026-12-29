# Nutrition tests

Run: `node --test tests/*.test.js` (Node 18+; no packages needed).

Covers macro math, serving / 100 g conversion, UPC-A / EAN-13 / UPC-E normalization,
Open Food Facts mapping (kcal vs kJ, per serving vs per 100 g), daily totals, edit read-back,
local-date day keys and midnight rollover, persistence, FORGE-FOOD parsing and CSV export.
Synthetic data only.
