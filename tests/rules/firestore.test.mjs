// Firestore-reglerna i emulatorn. Körs med `npm run test:rules`.
import { after, before, beforeEach, describe, test } from "node:test";
import { readFileSync } from "node:fs";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";

const ADMIN_EMAIL = "viktor@devember.se";
const LEGACY_ID = "legacy@example.com";

let env;

const anon = (uid) => env.authenticatedContext(uid, { firebase: { sign_in_provider: "anonymous" } }).firestore();
const apple = (uid, email, verified = true) =>
  env.authenticatedContext(uid, { email, email_verified: verified, firebase: { sign_in_provider: "apple.com" } }).firestore();
const nobody = () => env.unauthenticatedContext().firestore();

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-kudoo-rules",
    firestore: { rules: readFileSync("firebase/firestore.rules", "utf8") },
  });
});

after(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "users/alice"), { email: "alice", isAnonymous: true });
    await setDoc(doc(db, "users/alice/days/2026-12-01"), { dateKey: "2026-12-01" });
    await setDoc(doc(db, "users/alice/days/2026-12-01/foodEntries/e1"), { title: "Pasta" });
    await setDoc(doc(db, `users/${LEGACY_ID}`), { email: LEGACY_ID });
    await setDoc(doc(db, `users/${LEGACY_ID}/days/2026-12-01`), { dateKey: "2026-12-01" });
    await setDoc(doc(db, "users/claimed@example.com"), { email: "claimed@example.com", ownerUid: "carol" });
    await setDoc(doc(db, "users/claimed@example.com/days/2026-12-01"), { dateKey: "2026-12-01" });
    await setDoc(doc(db, "config/app"), { hardPaywall: true });
    await setDoc(doc(db, "food/f1"), { title: "Apple", imagePath: "food/f1/cover.jpg" });
    await setDoc(doc(db, "recipes/r1"), { title: "Soup" });
    await setDoc(doc(db, "oldStuff/x"), { a: 1 });
  });
});

describe("users – uid-konton", () => {
  test("ej inloggad kan inte läsa eller skriva", async () => {
    await assertFails(getDoc(doc(nobody(), "users/alice")));
    await assertFails(updateDoc(doc(nobody(), "users/alice"), { totalAppsOpen: 2 }));
    await assertFails(getDocs(collection(nobody(), "users")));
  });

  test("ägaren läser, uppdaterar och raderar sitt konto och sina dagar", async () => {
    const db = anon("alice");
    await assertSucceeds(getDoc(doc(db, "users/alice")));
    await assertSucceeds(updateDoc(doc(db, "users/alice"), { totalAppsOpen: 2 }));
    await assertSucceeds(getDocs(collection(db, "users/alice/days")));
    await assertSucceeds(setDoc(doc(db, "users/alice/days/2026-12-02"), { dateKey: "2026-12-02" }));
    await assertSucceeds(updateDoc(doc(db, "users/alice/days/2026-12-01"), { "points.used": 3 }));
    await assertSucceeds(getDocs(collection(db, "users/alice/days/2026-12-01/foodEntries")));
    await assertSucceeds(addDoc(collection(db, "users/alice/days/2026-12-01/foodEntries"), { title: "Soup" }));
    await assertSucceeds(deleteDoc(doc(db, "users/alice/days/2026-12-01/foodEntries/e1")));
    await assertSucceeds(deleteDoc(doc(db, "users/alice")));
  });

  test("någon annan kommer inte åt kontot", async () => {
    const db = anon("mallory");
    await assertFails(getDoc(doc(db, "users/alice")));
    await assertFails(updateDoc(doc(db, "users/alice"), { totalAppsOpen: 2 }));
    await assertFails(getDocs(collection(db, "users/alice/days")));
    await assertFails(addDoc(collection(db, "users/alice/days/2026-12-01/foodEntries"), { title: "x" }));
    await assertFails(deleteDoc(doc(db, "users/alice")));
    await assertFails(getDocs(collection(db, "users")));
  });

  test("nytt konto skapas bara på egen uid", async () => {
    await assertSucceeds(setDoc(doc(anon("bob"), "users/bob"), { email: "bob", ownerUid: "bob" }));
    await assertSucceeds(setDoc(doc(anon("dave"), "users/dave"), { email: "dave" })); // äldre appversioner
    await assertFails(setDoc(doc(anon("bob"), "users/someone-else"), { email: "x" }));
    await assertFails(setDoc(doc(anon("erin"), "users/erin"), { ownerUid: "bob" }));
    await assertFails(setDoc(doc(nobody(), "users/zed"), { email: "zed" }));
  });

  test("ownerUid kan inte pekas om till någon annan", async () => {
    await assertFails(updateDoc(doc(anon("alice"), "users/alice"), { ownerUid: "mallory" }));
    await assertSucceeds(updateDoc(doc(anon("alice"), "users/alice"), { ownerUid: "alice" }));
  });
});

describe("users – gamla e-postkonton", () => {
  test("utan ownerUid: anonym session kommer inte åt kontot (reglerna stängda)", async () => {
    const db = anon("carol");
    await assertFails(getDoc(doc(db, `users/${LEGACY_ID}`)));
    await assertFails(updateDoc(doc(db, `users/${LEGACY_ID}`), { ownerUid: "carol" }));
  });

  test("med ownerUid: ägaren kommer åt konto och dagar, andra inte", async () => {
    const db = anon("carol");
    await assertSucceeds(getDoc(doc(db, "users/claimed@example.com")));
    await assertSucceeds(updateDoc(doc(db, "users/claimed@example.com"), { totalAppsOpen: 5 }));
    await assertSucceeds(getDocs(collection(db, "users/claimed@example.com/days")));
    await assertSucceeds(setDoc(doc(db, "users/claimed@example.com/days/2026-12-02/foodEntries/e"), { title: "x" }));
    await assertFails(updateDoc(doc(db, "users/claimed@example.com"), { ownerUid: "mallory" }));

    const other = anon("mallory");
    await assertFails(getDoc(doc(other, "users/claimed@example.com")));
    await assertFails(updateDoc(doc(other, "users/claimed@example.com"), { ownerUid: "mallory" }));
    await assertFails(getDocs(collection(other, "users/claimed@example.com/days")));
  });

  test("Apple-inloggning med samma verifierade e-post kommer åt kontot och kan ta över ownerUid", async () => {
    const db = apple("apple-uid", "Legacy@Example.com");
    await assertSucceeds(getDoc(doc(db, `users/${LEGACY_ID}`)));
    await assertSucceeds(getDocs(collection(db, `users/${LEGACY_ID}/days`)));
    await assertSucceeds(updateDoc(doc(db, `users/${LEGACY_ID}`), { ownerUid: "apple-uid" }));
    const db2 = apple("apple-uid-2", "claimed@example.com");
    await assertSucceeds(updateDoc(doc(db2, "users/claimed@example.com"), { ownerUid: "apple-uid-2" }));
  });

  test("overifierad e-post eller annan e-post räcker inte", async () => {
    await assertFails(getDoc(doc(apple("x", LEGACY_ID, false), `users/${LEGACY_ID}`)));
    await assertFails(getDoc(doc(apple("y", "other@example.com"), `users/${LEGACY_ID}`)));
  });
});

describe("config", () => {
  test("alla kan läsa, ingen kan skriva", async () => {
    await assertSucceeds(getDoc(doc(nobody(), "config/app")));
    await assertSucceeds(getDoc(doc(nobody(), "config/paywall_reminder")));
    await assertFails(setDoc(doc(anon("alice"), "config/app"), { hardPaywall: false }));
    await assertFails(setDoc(doc(apple("v", ADMIN_EMAIL), "config/app"), { hardPaywall: false }));
  });
});

describe("katalog (food/recipes)", () => {
  test("inloggade läser, ej inloggade inte", async () => {
    await assertSucceeds(getDocs(collection(anon("alice"), "food")));
    await assertSucceeds(getDocs(collection(anon("alice"), "recipes")));
    await assertFails(getDocs(collection(nobody(), "food")));
    await assertFails(getDoc(doc(nobody(), "recipes/r1")));
  });

  test("bara admin skriver", async () => {
    await assertFails(setDoc(doc(anon("alice"), "food/f2"), { title: "x" }));
    await assertFails(setDoc(doc(nobody(), "recipes/r2"), { title: "x" }));
    await assertFails(setDoc(doc(apple("v", ADMIN_EMAIL, false), "food/f2"), { title: "x" }));
    const admin = apple("admin-uid", ADMIN_EMAIL);
    await assertSucceeds(setDoc(doc(admin, "food/f2"), { title: "Banana" }));
    await assertSucceeds(setDoc(doc(admin, "recipes/r2"), { title: "Stew" }));
    await assertSucceeds(deleteDoc(doc(admin, "food/f2")));
  });
});

describe("feedback", () => {
  const valid = (extra = {}) => ({
    type: "bug",
    message: "The scan button does nothing",
    status: "new",
    createdAt: serverTimestamp(),
    ...extra,
  });

  test("giltig post skapas även utan inloggning", async () => {
    await assertSucceeds(addDoc(collection(nobody(), "feedback"), valid()));
    await assertSucceeds(addDoc(collection(anon("alice"), "feedback"), valid({ authUid: "alice", userId: "alice" })));
  });

  test("fel form, fel authUid eller läsning nekas", async () => {
    await assertFails(addDoc(collection(nobody(), "feedback"), valid({ message: "short" })));
    await assertFails(addDoc(collection(nobody(), "feedback"), valid({ type: "spam" })));
    await assertFails(addDoc(collection(nobody(), "feedback"), valid({ extra: true })));
    await assertFails(addDoc(collection(nobody(), "feedback"), valid({ authUid: "alice" })));
    await assertFails(addDoc(collection(anon("mallory"), "feedback"), valid({ authUid: "alice" })));
    await assertFails(getDocs(collection(anon("alice"), "feedback")));
  });
});

describe("allt annat", () => {
  test("okända samlingar är stängda", async () => {
    await assertFails(getDoc(doc(anon("alice"), "oldStuff/x")));
    await assertFails(setDoc(doc(anon("alice"), "oldStuff/y"), { a: 1 }));
    await assertFails(getDoc(doc(nobody(), "oldStuff/x")));
  });
});
