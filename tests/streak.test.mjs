import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeStepStreak,
  dateKeyAtOffset,
  jointStreak,
  localDateKey,
  mergeStepDays,
  shiftDateKey,
  visibleFriendState,
} from "../utils/streak.ts";

test("shiftDateKey går över månads- och årsskiften", () => {
  assert.equal(shiftDateKey("2026-03-01", -1), "2026-02-28");
  assert.equal(shiftDateKey("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftDateKey("2026-03-29", 1), "2026-03-30"); // sommartid i Europa
});

test("localDateKey är lokal dag, inte UTC", () => {
  assert.equal(localDateKey(new Date(2026, 11, 1, 0, 30)), "2026-12-01");
});

test("HealthKit och dagdokument slås ihop, högsta värdet vinner", () => {
  const merged = mergeStepDays(
    [{ dateKey: "2026-12-01", steps: 6200 }, { dateKey: "2026-11-30", steps: 300 }],
    [{ dateKey: "2026-11-30", progress: { steps: 5400 } }, { progress: { steps: 9999 } }],
  );
  assert.deepEqual(merged, { "2026-12-01": 6200, "2026-11-30": 5400 });
});

test("steg-streak räknar från i dag när målet är nått i dag", () => {
  const s = { "2026-12-01": 5000, "2026-11-30": 8000, "2026-11-29": 5100, "2026-11-28": 4999 };
  assert.deepEqual(computeStepStreak(s, "2026-12-01"), { streak: 3, streakLastDay: "2026-12-01" });
});

test("streaken lever från i går tills dagen är slut", () => {
  const s = { "2026-12-01": 1200, "2026-11-30": 8000, "2026-11-29": 6000 };
  assert.deepEqual(computeStepStreak(s, "2026-12-01"), { streak: 2, streakLastDay: "2026-11-30" });
});

test("dag under målet bryter streaken", () => {
  const s = { "2026-12-01": 7000, "2026-11-30": 4000, "2026-11-29": 9000 };
  assert.deepEqual(computeStepStreak(s, "2026-12-01"), { streak: 1, streakLastDay: "2026-12-01" });
});

test("ingen streak", () => {
  assert.deepEqual(computeStepStreak({}, "2026-12-01"), { streak: 0, streakLastDay: null });
  assert.deepEqual(computeStepStreak({ "2026-11-25": 9000 }, "2026-12-01"), { streak: 0, streakLastDay: null });
});

test("vännens datum räknas med vännens tidszon", () => {
  const now = Date.UTC(2026, 11, 1, 23, 30);
  assert.equal(dateKeyAtOffset(60, now), "2026-12-02"); // Sverige 00:30
  assert.equal(dateKeyAtOffset(-300, now), "2026-12-01"); // New York 18:30
});

const base = {
  streak: 6,
  streakLastDay: "2026-12-01",
  todayKey: "2026-12-01",
  todayStatus: "done",
  stepsToday: 7300,
  stepsConnected: true,
  utcOffsetMin: 60,
};

test("vän som nått målet i dag", () => {
  const now = Date.UTC(2026, 11, 1, 12, 0);
  assert.deepEqual(visibleFriendState(base, now), { streak: 6, goalDone: true, stepsToday: 7300, stepsConnected: true });
});

test("efter dagbytet: 0 steg men streaken från i går lever", () => {
  const now = Date.UTC(2026, 11, 2, 8, 0); // 09:00 i Sverige 2/12
  assert.deepEqual(visibleFriendState(base, now), { streak: 6, goalDone: false, stepsToday: 0, stepsConnected: true });
});

test("streak som slutade i förrgår visas som 0", () => {
  const now = Date.UTC(2026, 11, 3, 8, 0);
  assert.equal(visibleFriendState(base, now).streak, 0);
});

test("på väg mot målet i dag", () => {
  const now = Date.UTC(2026, 11, 2, 12, 0);
  const s = { ...base, streak: 3, todayKey: "2026-12-02", todayStatus: "none", stepsToday: 2400 };
  assert.deepEqual(visibleFriendState(s, now), { streak: 3, goalDone: false, stepsToday: 2400, stepsConnected: true });
});

test("utan stegräkning", () => {
  const now = Date.UTC(2026, 11, 1, 12, 0);
  const s = { ...base, streak: 0, streakLastDay: null, todayStatus: "none", stepsToday: 0, stepsConnected: false };
  assert.equal(visibleFriendState(s, now).stepsConnected, false);
  assert.deepEqual(visibleFriendState(null), { streak: 0, goalDone: false, stepsToday: 0, stepsConnected: false });
});

test("gemensam streak är den kortaste", () => {
  assert.equal(jointStreak(6, 12), 6);
  assert.equal(jointStreak(0, 12), 0);
});
