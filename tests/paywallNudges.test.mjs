// Kör: npm test
import test from "node:test";
import assert from "node:assert/strict";
import {
  planPaywallNudges,
  pickFirstMeal,
  resolveOfferCode,
  offerRedeemUrl,
} from "../services/paywallNudges.ts";

const at = (h, m = 0) => new Date(2026, 11, 1, h, m, 0);
const meal = { title: "Pasta salad", points: 6 };

test("påminnelse dag 1 och erbjudande dag 4, samma klockslag", () => {
  const [reminder, offer] = planPaywallNudges(at(13, 15), meal, true);
  assert.equal(reminder.id, "paywall_day1");
  assert.equal(reminder.date.getDate(), 2);
  assert.equal(offer.id, "paywall_offer_day4");
  assert.equal(offer.target, "offer");
  assert.equal(offer.date.getDate(), 5);
  assert.equal(offer.date.getHours(), 13);
  assert.equal(offer.date.getMinutes(), 15);
});

test("tysta timmar: sen kväll flyttas till 20:30, natt till 09:00", () => {
  const late = planPaywallNudges(at(23, 40), meal, true)[0].date;
  assert.deepEqual([late.getHours(), late.getMinutes()], [20, 30]);
  const early = planPaywallNudges(at(5, 0), meal, true)[0].date;
  assert.deepEqual([early.getHours(), early.getMinutes()], [9, 0]);
});

test("avstängda erbjudanden: bara påminnelsen", () => {
  const planned = planPaywallNudges(at(12), meal, false);
  assert.deepEqual(planned.map((n) => n.id), ["paywall_day1"]);
});

test("texten nämner måltiden, annars allmän text", () => {
  assert.match(planPaywallNudges(at(12), meal, true)[0].title, /pasta salad was 6 points/);
  assert.equal(planPaywallNudges(at(12), null, true)[0].title, "Your plan is ready 📸");
});

test("första måltiden: senaste posten med titel och poäng", () => {
  assert.deepEqual(pickFirstMeal([{ title: "Toast", points: 3.4 }, { foo: 1 }]), { title: "Toast", points: 3 });
  assert.equal(pickFirstMeal([]), null);
  assert.equal(pickFirstMeal(undefined), null);
});

test("erbjudandekoden: config vinner, annars COMEBACK", () => {
  assert.equal(resolveOfferCode({ comebackOfferCode: " XMAS " }), "XMAS");
  assert.equal(resolveOfferCode(null), "COMEBACK");
  assert.match(offerRedeemUrl("COMEBACK"), /id=6761327514&code=COMEBACK$/);
});
