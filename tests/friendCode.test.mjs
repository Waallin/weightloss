import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FRIEND_CODE_PATTERN,
  avatarColorFor,
  distinctColors,
  cleanName,
  codePrefix,
  friendshipId,
  initialOf,
  makeFriendCode,
  normalizeFriendCode,
} from "../utils/friendCode.ts";

test("prefix av namnet", () => {
  assert.equal(codePrefix("Emma"), "EMMA");
  assert.equal(codePrefix("Åsa-Märta"), "ASAMA");
  assert.equal(codePrefix("Zoë"), "ZOE");
  assert.equal(codePrefix("李"), "KUDOO");
  assert.equal(codePrefix("  "), "KUDOO");
});

test("koder följer mönstret", () => {
  for (let i = 0; i < 200; i++) {
    const code = makeFriendCode("Emma Lund");
    assert.match(code, FRIEND_CODE_PATTERN);
    assert.ok(code.startsWith("EMMAL-"));
  }
  assert.equal(makeFriendCode("Sara", () => 0), "SARA-222");
});

test("inskriven kod normaliseras", () => {
  assert.equal(normalizeFriendCode("EMMA-7K3"), "EMMA-7K3");
  assert.equal(normalizeFriendCode(" emma 7k3 "), "EMMA-7K3");
  assert.equal(normalizeFriendCode("emma7k3"), "EMMA-7K3");
  assert.equal(normalizeFriendCode("EMMA-7K"), null);
  assert.equal(normalizeFriendCode("EMMA-0K3"), null); // 0 finns inte i alfabetet
  assert.equal(normalizeFriendCode(""), null);
});

test("namn", () => {
  assert.equal(cleanName("  Emma   Lund "), "Emma Lund");
  assert.equal(cleanName("   "), null);
  assert.equal(cleanName("A".repeat(30))?.length, 20);
});

test("avatar och id", () => {
  assert.equal(avatarColorFor("abc"), avatarColorFor("abc"));
  assert.equal(initialOf("emma"), "E");
  assert.equal(initialOf(""), "?");
  assert.equal(friendshipId("b", "a"), "a_b");
  assert.equal(friendshipId("a", "b"), "a_b");
});

test("olika färger i samma rad", () => {
  const c = distinctColors([
    { uid: "me", color: "#14A3A3" },
    { uid: "emma", color: "#14A3A3" },
    { uid: "sara", color: "#14A3A3" },
  ]);
  assert.equal(c.me, "#14A3A3");
  assert.equal(new Set(Object.values(c)).size, 3);
});
