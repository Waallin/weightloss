// Storage-reglerna i emulatorn. Körs med `npm run test:rules`.
import { after, before, beforeEach, describe, test } from "node:test";
import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import { deleteObject, getDownloadURL, ref, uploadBytes } from "firebase/storage";

const IMAGE = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const jpeg = { contentType: "image/jpeg" };

let env;
const anon = (uid) => env.authenticatedContext(uid).storage();
const verified = () =>
  env.authenticatedContext("v-uid", { email: "viktor@devember.se", email_verified: true }).storage();
const nobody = () => env.unauthenticatedContext().storage();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-kudoo-rules",
    storage: { rules: readFileSync("firebase/storage.rules", "utf8") },
  });
});

after(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearStorage();
  await env.withSecurityRulesDisabled(async (ctx) => {
    await uploadBytes(ref(ctx.storage(), "food/f1/cover.jpg"), IMAGE, jpeg);
    await uploadBytes(ref(ctx.storage(), "recipes/r1/cover.jpg"), IMAGE, jpeg);
    await uploadBytes(ref(ctx.storage(), "feedback/shot.jpg"), IMAGE, jpeg);
    await uploadBytes(ref(ctx.storage(), "other/x.jpg"), IMAGE, jpeg);
  });
});

describe("katalogbilder", () => {
  test("inloggade läser, ej inloggade inte", async () => {
    await assertSucceeds(getDownloadURL(ref(anon("alice"), "food/f1/cover.jpg")));
    await assertSucceeds(getDownloadURL(ref(anon("alice"), "recipes/r1/cover.jpg")));
    await assertFails(getDownloadURL(ref(nobody(), "food/f1/cover.jpg")));
  });

  test("ingen klient kan ladda upp, skriva över eller radera", async () => {
    await assertFails(uploadBytes(ref(anon("alice"), "food/f2/cover.jpg"), IMAGE, jpeg));
    await assertFails(uploadBytes(ref(nobody(), "recipes/r2/cover.jpg"), IMAGE, jpeg));
    await assertFails(uploadBytes(ref(verified(), "food/f2/cover.jpg"), IMAGE, jpeg));
    await assertFails(uploadBytes(ref(verified(), "food/f1/cover.jpg"), IMAGE, jpeg));
    await assertFails(deleteObject(ref(anon("alice"), "food/f1/cover.jpg")));
    await assertFails(deleteObject(ref(verified(), "recipes/r1/cover.jpg")));
  });
});

describe("feedback", () => {
  test("bild kan laddas upp men inte läsas eller skrivas över", async () => {
    await assertSucceeds(uploadBytes(ref(nobody(), "feedback/new.jpg"), IMAGE, jpeg));
    await assertFails(uploadBytes(ref(nobody(), "feedback/new.txt"), IMAGE, { contentType: "text/plain" }));
    await assertFails(getDownloadURL(ref(anon("alice"), "feedback/shot.jpg")));
    await assertFails(uploadBytes(ref(anon("alice"), "feedback/shot.jpg"), IMAGE, jpeg));
    await assertFails(deleteObject(ref(anon("alice"), "feedback/shot.jpg")));
  });
});

describe("allt annat", () => {
  test("okända sökvägar är stängda", async () => {
    await assertFails(getDownloadURL(ref(anon("alice"), "other/x.jpg")));
    await assertFails(uploadBytes(ref(anon("alice"), "users/alice/x.jpg"), IMAGE, jpeg));
  });
});
