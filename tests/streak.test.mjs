import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeStreak,
  dateKeyAtOffset,
  jointStreak,
  localDateKey,
  shiftDateKey,
  visibleFriendState,
} from "../utils/streak.ts";

const day = (dateKey, used = 3) => ({ dateKey, points: { used } });

test("shiftDateKey går över månads- och årsskiften", () => {
  assert.equal(shiftDateKey("2026-03-01", -1), "2026-02-28");
  assert.equal(shiftDateKey("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftDateKey("2026-03-29", 1), "2026-03-30"); // sommartid i Europa
});

test("localDateKey är lokal dag, inte UTC", () => {
  const d = new Date(2026, 11, 1, 0, 30); // 00:30 lokal tid
  assert.equal(localDateKey(d), "2026-12-01");
});

test("streak räknar från i dag när i dag är loggad", () => {
  const days = [day("2026-12-01"), day("2026-11-30"), day("2026-11-29"), day("2026-11-27")];
  assert.deepEqual(computeStreak(days, "2026-12-01"), { streak: 3, streakLastDay: "2026-12-01" });
});

test("streak lever från i går tills dagen är slut", () => {
  const days = [day("2026-11-30"), day("2026-11-29")];
  assert.deepEqual(computeStreak(days, "2026-12-01"), { streak: 2, streakLastDay: "2026-11-30" });
});

test("dag utan loggad mat bryter streaken, även om dokumentet finns", () => {
  const days = [day("2026-12-01"), day("2026-11-30", 0), day("2026-11-29")];
  assert.deepEqual(computeStreak(days, "2026-12-01"), { streak: 1, streakLastDay: "2026-12-01" });
});

test("ingen streak", () => {
  assert.deepEqual(computeStreak([day("2026-11-25")], "2026-12-01"), { streak: 0, streakLastDay: null });
  assert.deepEqual(computeStreak([], "2026-12-01"), { streak: 0, streakLastDay: null });
});

test("över poängen räknas fortfarande som loggad dag", () => {
  const days = [{ dateKey: "2026-12-01", points: { used: 40, total: 20 } }];
  assert.equal(computeStreak(days, "2026-12-01").streak, 1);
});

test("vännens datum räknas med vännens tidszon", () => {
  const now = Date.UTC(2026, 11, 1, 23, 30); // 23:30 UTC
  assert.equal(dateKeyAtOffset(60, now), "2026-12-02"); // Sverige: 00:30
  assert.equal(dateKeyAtOffset(-300, now), "2026-12-01"); // New York: 18:30
});

test("vän som loggat i dag", () => {
  const now = Date.UTC(2026, 11, 1, 12, 0);
  const s = { streak: 6, streakLastDay: "2026-12-01", todayKey: "2026-12-01", todayStatus: "logged", utcOffsetMin: 60 };
  assert.deepEqual(visibleFriendState(s, now), { streak: 6, loggedToday: true });
});

test("efter dagbytet: ⏳ men streaken från i går lever", () => {
  const now = Date.UTC(2026, 11, 2, 8, 0); // 09:00 i Sverige 2/12
  const s = { streak: 6, streakLastDay: "2026-12-01", todayKey: "2026-12-01", todayStatus: "logged", utcOffsetMin: 60 };
  assert.deepEqual(visibleFriendState(s, now), { streak: 6, loggedToday: false });
});

test("streak som slutade i förrgår visas som 0", () => {
  const now = Date.UTC(2026, 11, 3, 8, 0);
  const s = { streak: 6, streakLastDay: "2026-12-01", todayKey: "2026-12-01", todayStatus: "logged", utcOffsetMin: 60 };
  assert.deepEqual(visibleFriendState(s, now), { streak: 0, loggedToday: false });
});

test("inte loggat i dag men streak från i går", () => {
  const now = Date.UTC(2026, 11, 2, 12, 0);
  const s = { streak: 3, streakLastDay: "2026-12-01", todayKey: "2026-12-02", todayStatus: "none", utcOffsetMin: 60 };
  assert.deepEqual(visibleFriendState(s, now), { streak: 3, loggedToday: false });
});

test("saknad profil", () => {
  assert.deepEqual(visibleFriendState(null), { streak: 0, loggedToday: false });
});

test("gemensam streak är den kortaste", () => {
  assert.equal(jointStreak(6, 12), 6);
  assert.equal(jointStreak(0, 12), 0);
});
