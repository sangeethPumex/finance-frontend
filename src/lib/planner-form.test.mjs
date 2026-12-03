// Run: node src/lib/planner-form.test.mjs
import assert from "node:assert/strict";
import { fromDay, paise, readFields, toDay } from "./planner-form.ts";

assert.equal(paise("₹1,50,000.5"), 15000050);
assert.equal(paise(""), 0);
assert.equal(paise("-4"), null);
assert.equal(paise("1.234"), null);
assert.equal(toDay(fromDay("2027-02-14")), "2027-02-14");
assert.equal(fromDay("2027-02-14"), "2027-02-13T18:30:00.000Z");

const form = new FormData();
form.set("events.wedding.venue", " Hall ");
form.set("paidBy", "");
form.append("events2", "wedding");
form.append("events2", "reception");
form.set("tags", "a, b,,");
const { values, error } = readFields([
  { name: "events.wedding.venue", label: "Venue" },
  { name: "paidBy", label: "Paid by", type: "select", nullable: true },
  { name: "events2", label: "Events", type: "multi" },
  { name: "tags", label: "Tags", type: "tags" },
  { name: "sent", label: "Sent", type: "checkbox" },
], form);
assert.equal(error, undefined);
assert.deepEqual(values, { events: { wedding: { venue: "Hall" } }, paidBy: null, events2: ["wedding", "reception"], tags: ["a", "b"], sent: false });
assert.match(readFields([{ name: "x", label: "Item", required: true }], form).error, /Item is required/);
console.log("planner-form ok");
