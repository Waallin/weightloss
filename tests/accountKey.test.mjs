import { test } from "node:test";
import assert from "node:assert/strict";
import { accountKeyType, accountOwnerState } from "../utils/accountKey.ts";

test("e-post som id är ett gammalt konto", () => {
  assert.equal(accountKeyType("anna@example.com"), "email");
  assert.equal(accountKeyType("Xy12abcUID"), "uid");
  assert.equal(accountKeyType(undefined), "uid");
});

test("ägarläge", () => {
  assert.equal(accountOwnerState({ email: "uid123" }), "uid");
  assert.equal(accountOwnerState({ email: "a@b.se" }), "missing");
  assert.equal(accountOwnerState({ email: "a@b.se", ownerUid: "u1" }), "claimed");
});
