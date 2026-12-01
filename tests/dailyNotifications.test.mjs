// Kör: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { planDailyNotifications, ACTIVE_NOTIFICATION_DAYS } from "../services/dailyNotifications.ts";

const morning = new Date(2026, 11, 1, 8, 0, 0);

test("utan provperiod eller Premium schemaläggs inget", () => {
  assert.deepEqual(planDailyNotifications(morning, false), []);
});

test("släppt förbi spärren: tre notiser per dag i tre dagar", () => {
  const planned = planDailyNotifications(morning, true);
  assert.equal(planned.length, 3 * ACTIVE_NOTIFICATION_DAYS);
  assert.deepEqual(planned.slice(0, 3).map((n) => n.date.getHours()), [12, 16, 20]);
});

test("tider som redan passerat i dag hoppas över", () => {
  const evening = new Date(2026, 11, 1, 17, 0, 0);
  const planned = planDailyNotifications(evening, true);
  assert.equal(planned.length, 3 * ACTIVE_NOTIFICATION_DAYS - 2);
  assert.ok(planned.every((n) => n.date > evening));
});
