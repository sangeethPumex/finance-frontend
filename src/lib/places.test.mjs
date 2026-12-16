// Run: node src/lib/places.test.mjs
import assert from "node:assert/strict";
import { placesOf } from "./places.ts";
import { vendorStats } from "./vendor-stats.ts";

const k = (lat, lng, paise, name, vendorId) => ({ lat, lng, paise, name, vendorId });
const ps = placesOf([k(12.9711, 77.5941, 50000, "Kadal", "v1"), k(12.9712, 77.5942, 70000, "Kadal", "v1"), k(12.9713, 77.5943, 10000, "Chai"), k(13.2, 77.7, 999, "Far")]);
assert.equal(ps.length, 2);
assert.deepEqual([ps[0].name, ps[0].visits, ps[0].paise, ps[0].others, ps[0].vendorId], ["Kadal", 3, 130000, 1, "v1"]);
assert.equal(placesOf([]).length, 0);

assert.equal(vendorStats([]), null);
const one = vendorStats([{ paise: 20000, at: "2026-11-02T10:00:00Z" }]);
assert.deepEqual([one.count, one.avg, one.gapDays, one.trendPct, one.perMonth], [1, 20000, null, null, 1]);
const sales = [["2026-05-01", 100], ["2026-06-01", 100], ["2026-09-01", 150], ["2026-10-01", 150], ["2026-11-01", 150]].map(([d, r]) => ({ paise: r * 100, at: `${d}T00:00:00Z` }));
const st = vendorStats(sales);
assert.equal(st.total, 65000); assert.equal(st.avg, 13000); assert.equal(st.months.length, 5);
assert.equal(Math.round(st.trendPct), 50);
console.log("places ok");
