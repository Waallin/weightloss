import { test } from "node:test";
import assert from "node:assert/strict";
import {
  OBSTACLES,
  birthYearForAgeGroup,
  confidenceFeedback,
  planHeadline,
  estimateGoalDate,
  isHealthyGoal,
  minHealthyWeightKg,
  projectedWeightAt,
  stepGoalForBand,
  targetEventDate,
  upcomingMonths,
  weeksToGoal,
} from "../utils/onboardingPlan.ts";

test("målvikt under BMI 18,5 stoppas", () => {
  // 175 cm: 18,5 * 1,75² = 56,66 kg
  assert.equal(minHealthyWeightKg(175), 57);
  assert.equal(isHealthyGoal(57, 175), true);
  assert.equal(isHealthyGoal(56, 175), false);
});

test("måldatum i jämnt tempo, 1 kg i veckan", () => {
  assert.equal(weeksToGoal(90, 80), 10);
  assert.equal(weeksToGoal(90, 89.8), 1);
  assert.equal(weeksToGoal(80, 80), 0);
  assert.equal(weeksToGoal(80, 85), 0);
  const today = new Date(2026, 11, 8);
  const date = estimateGoalDate(90, 80, today);
  assert.equal(date.getFullYear(), 2027);
  assert.equal(date.getMonth(), 1); // 10 veckor efter 8 dec = 16 februari
  assert.equal(date.getDate(), 16);
  assert.equal(estimateGoalDate(80, 80, today), null);
});

test("uppskattad vikt ett datum går aldrig under målet", () => {
  const today = new Date(2026, 11, 8);
  assert.equal(projectedWeightAt(90, 80, new Date(2026, 11, 22), today), 88);
  assert.equal(projectedWeightAt(90, 80, new Date(2028, 0, 1), today), 80);
});

test("jul och nyår ger nästa datum som inte har passerat", () => {
  const today = new Date(2026, 11, 8);
  assert.deepEqual(targetEventDate("christmas", null, today), new Date(2026, 11, 25));
  assert.deepEqual(targetEventDate("christmas", null, new Date(2026, 11, 26)), new Date(2027, 11, 25));
  assert.deepEqual(targetEventDate("new_year", null, today), new Date(2027, 0, 1));
  assert.deepEqual(targetEventDate("holiday", 2, today), new Date(2027, 1, 15));
  assert.equal(targetEventDate("holiday", null, today), null);
  assert.equal(targetEventDate("none", null, today), null);
});

test("månadsväljaren börjar nästa månad", () => {
  const months = upcomingMonths(new Date(2026, 11, 8), 3);
  assert.deepEqual(months.map((m) => m.label), ["Jan 2027", "Feb 2027", "Mar 2027"]);
});

test("stegmål nära där användaren är", () => {
  assert.equal(stepGoalForBand("under_3k"), 4000);
  assert.equal(stepGoalForBand("10k_plus"), 10000);
  assert.equal(stepGoalForBand(null), 6000);
});

test("åldersgruppens födelseår", () => {
  assert.equal(birthYearForAgeGroup("30-44", 2026), 1989);
  assert.equal(birthYearForAgeGroup("under-18", 2026), 2010);
});

test("betalväggens rubrik byggs av mål, motivation och datum", () => {
  assert.equal(planHeadline("80 kg", "confidence", "14 March"), "Your plan to reach 80 kg and feel confident by 14 March");
  assert.equal(planHeadline("80 kg", null, "14 March"), "Your plan to reach 80 kg by 14 March");
  assert.equal(planHeadline("176 lb", "energy", null), "Your plan to reach 176 lb and have more energy");
});

test("låg tilltro möts med att planen börjar smått", () => {
  assert.equal(confidenceFeedback(1), "That’s normal. That’s why your plan starts small.");
  assert.equal(confidenceFeedback(2), "That’s normal. That’s why your plan starts small.");
  assert.notEqual(confidenceFeedback(4), confidenceFeedback(2));
});

test("spegeltexterna nämner inga varumärken", () => {
  for (const o of OBSTACLES) assert.doesNotMatch(o.mirror, /slimming|weight ?watchers|\bWW\b|noom/i);
});
