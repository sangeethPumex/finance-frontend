// Run: node src/lib/location.test.mjs
import assert from "node:assert/strict";
import { parseLocation } from "./location.ts";

const blr = { lat: 12.9716, lng: 77.5946 };
assert.deepEqual(parseLocation("12.9716, 77.5946"), blr);
assert.deepEqual(parseLocation("https://www.google.com/maps/@12.9716,77.5946,15z"), blr);
assert.deepEqual(parseLocation("https://www.google.com/maps/search/?api=1&query=12.9716%2C77.5946"), blr);
assert.deepEqual(parseLocation("https://www.google.com/maps/place/MG+Road/@12.97,77.6,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d12.9716!4d77.5946"), blr);
assert.deepEqual(parseLocation("-33.8688,151.2093"), { lat: -33.8688, lng: 151.2093 });
assert.equal(parseLocation("https://maps.app.goo.gl/abc123"), null);
assert.equal(parseLocation("200, 77"), null);
assert.equal(parseLocation(""), null);
console.log("location ok");
