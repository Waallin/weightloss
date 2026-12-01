// Vänreglerna i emulatorn. Körs med `npm run test:rules`.
import { after, before, beforeEach, describe, test } from "node:test";
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";

let env;
const as = (uid) => env.authenticatedContext(uid).firestore();
const nobody = () => env.unauthenticatedContext().firestore();
const pair = (a, b) => (a < b ? `${a}_${b}` : `${b}_${a}`);

const profile = (extra = {}) => ({
  name: "Emma",
  avatarColor: "#16B97B",
  friendCode: "EMMA-7K3",
  streak: 6,
  streakLastDay: "2026-12-01",
  todayKey: "2026-12-01",
  todayStatus: "done",
  stepsToday: 7300,
  stepsConnected: true,
  utcOffsetMin: 60,
  updatedAt: serverTimestamp(),
  ...extra,
});

const request = (from, to, extra = {}) => ({
  users: [from, to].sort(),
  status: "pending",
  requestedBy: from,
  requesterName: "Emma",
  recipientName: "Sara",
  createdAt: serverTimestamp(),
  ...extra,
});

before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-kudoo-friends",
    firestore: { rules: readFileSync("firebase/firestore.rules", "utf8") },
  });
});
after(async () => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const base = { name: "X", friendCode: "X-222", streak: 1, todayKey: "2026-12-01", todayStatus: "none", stepsToday: 0, stepsConnected: true, utcOffsetMin: 0 };
    for (const uid of ["emma", "sara", "olle", "mallory"]) {
      await setDoc(doc(db, `publicProfiles/${uid}`), { ...base, name: uid });
    }
    await setDoc(doc(db, "friendCodes/SARA-ABC"), { uid: "sara", name: "Sara" });
    // emma och olle är vänner, sara har en väntande förfrågan från mallory
    await setDoc(doc(db, `friendships/${pair("emma", "olle")}`), { ...request("emma", "olle"), status: "accepted", createdAt: new Date() });
    await setDoc(doc(db, `friendships/${pair("mallory", "sara")}`), { ...request("mallory", "sara"), createdAt: new Date() });
  });
});

describe("friendCodes", () => {
  test("inloggad kan slå upp en kod men inte lista", async () => {
    await assertSucceeds(getDoc(doc(as("emma"), "friendCodes/SARA-ABC")));
    await assertSucceeds(getDoc(doc(as("emma"), "friendCodes/NOPE-222"))); // finns inte, men får fråga
    await assertFails(getDocs(collection(as("emma"), "friendCodes")));
    await assertFails(getDoc(doc(nobody(), "friendCodes/SARA-ABC")));
  });

  test("skapa egen kod, inte åt någon annan, inte ta över en befintlig", async () => {
    const ok = { uid: "emma", name: "Emma", createdAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(as("emma"), "friendCodes/EMMA-7K3"), ok));
    await assertFails(setDoc(doc(as("emma"), "friendCodes/EMMA-7K4"), { ...ok, uid: "sara" }));
    await assertFails(setDoc(doc(as("emma"), "friendCodes/SARA-ABC"), ok)); // finns redan = update
    await assertFails(setDoc(doc(as("emma"), "friendCodes/emma-7k3"), ok)); // fel format
    await assertFails(setDoc(doc(as("emma"), "friendCodes/EMMA-7K5"), { ...ok, name: "" }));
  });

  test("ägaren kan byta namn och radera, andra inte", async () => {
    await assertSucceeds(updateDoc(doc(as("sara"), "friendCodes/SARA-ABC"), { name: "Sara L" }));
    await assertFails(updateDoc(doc(as("sara"), "friendCodes/SARA-ABC"), { uid: "emma" }));
    await assertFails(updateDoc(doc(as("emma"), "friendCodes/SARA-ABC"), { name: "Hacked" }));
    await assertFails(deleteDoc(doc(as("emma"), "friendCodes/SARA-ABC")));
    await assertSucceeds(deleteDoc(doc(as("sara"), "friendCodes/SARA-ABC")));
  });
});

describe("publicProfiles", () => {
  test("ägaren skriver sin profil med rätt form", async () => {
    await assertSucceeds(setDoc(doc(as("emma"), "publicProfiles/emma"), profile()));
    await assertSucceeds(updateDoc(doc(as("emma"), "publicProfiles/emma"), { streak: 7, todayStatus: "none", stepsToday: 4100, updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as("emma"), "publicProfiles/sara"), profile()));
  });

  test("vikt, mat eller okända fält nekas", async () => {
    await assertFails(setDoc(doc(as("emma"), "publicProfiles/emma"), profile({ weight: 80 })));
    await assertFails(setDoc(doc(as("emma"), "publicProfiles/emma"), profile({ pointsUsed: 12 })));
    await assertFails(setDoc(doc(as("emma"), "publicProfiles/emma"), profile({ todayStatus: "logged" })));
    await assertFails(setDoc(doc(as("emma"), "publicProfiles/emma"), profile({ stepsToday: -5 })));
    await assertFails(setDoc(doc(as("emma"), "publicProfiles/emma"), profile({ stepsToday: 123.4 })));
    await assertFails(setDoc(doc(as("emma"), "publicProfiles/emma"), profile({ stepsToday: 900000 })));
    await assertFails(setDoc(doc(as("emma"), "publicProfiles/emma"), profile({ stepsConnected: "yes" })));
    await assertFails(setDoc(doc(as("emma"), "publicProfiles/emma"), profile({ caloriesBurned: 300 })));
    await assertFails(setDoc(doc(as("emma"), "publicProfiles/emma"), profile({ streak: -1 })));
    await assertFails(setDoc(doc(as("emma"), "publicProfiles/emma"), profile({ streak: 1.5 })));
    await assertFails(setDoc(doc(as("emma"), "publicProfiles/emma"), profile({ todayKey: "1 dec" })));
    await assertFails(setDoc(doc(as("emma"), "publicProfiles/emma"), profile({ name: "A".repeat(21) })));
  });

  test("bara ägaren och accepterade vänner läser", async () => {
    await assertSucceeds(getDoc(doc(as("emma"), "publicProfiles/emma")));
    await assertSucceeds(getDoc(doc(as("emma"), "publicProfiles/olle")));
    await assertSucceeds(getDoc(doc(as("olle"), "publicProfiles/emma")));
    await assertFails(getDoc(doc(as("emma"), "publicProfiles/sara"))); // ingen vänskap
    await assertFails(getDoc(doc(as("mallory"), "publicProfiles/sara"))); // bara väntande
    await assertFails(getDoc(doc(as("sara"), "publicProfiles/mallory")));
    await assertFails(getDoc(doc(nobody(), "publicProfiles/emma")));
    await assertFails(getDocs(collection(as("emma"), "publicProfiles")));
  });

  test("efter borttagen vänskap kan profilen inte läsas", async () => {
    await assertSucceeds(deleteDoc(doc(as("olle"), `friendships/${pair("emma", "olle")}`)));
    await assertFails(getDoc(doc(as("emma"), "publicProfiles/olle")));
  });
});

describe("friendships", () => {
  test("skicka förfrågan", async () => {
    await assertSucceeds(setDoc(doc(as("emma"), `friendships/${pair("emma", "sara")}`), request("emma", "sara")));
  });

  test("felaktiga förfrågningar nekas", async () => {
    const id = pair("emma", "sara");
    await assertFails(setDoc(doc(as("emma"), `friendships/${id}`), request("emma", "sara", { status: "accepted" })));
    await assertFails(setDoc(doc(as("emma"), `friendships/${id}`), request("emma", "sara", { requestedBy: "sara" })));
    await assertFails(setDoc(doc(as("emma"), `friendships/${pair("olle", "sara")}`), request("olle", "sara")));
    await assertFails(setDoc(doc(as("emma"), `friendships/sara_emma`), request("emma", "sara"))); // fel id
    await assertFails(setDoc(doc(as("emma"), `friendships/${pair("emma", "ghost")}`), request("emma", "ghost"))); // finns inte
    await assertFails(setDoc(doc(as("emma"), `friendships/emma_emma`), { ...request("emma", "sara"), users: ["emma", "emma"] }));
    await assertFails(setDoc(doc(as("emma"), `friendships/${id}`), request("emma", "sara", { extra: 1 })));
    // redan vänner: att skriva över är en update och nekas
    await assertFails(setDoc(doc(as("emma"), `friendships/${pair("emma", "olle")}`), request("emma", "olle")));
  });

  test("bara mottagaren kan acceptera", async () => {
    const id = pair("mallory", "sara");
    await assertFails(updateDoc(doc(as("mallory"), `friendships/${id}`), { status: "accepted", acceptedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as("emma"), `friendships/${id}`), { status: "accepted", acceptedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(as("sara"), `friendships/${id}`), { status: "accepted", acceptedAt: serverTimestamp(), requesterName: "X" }));
    await assertSucceeds(updateDoc(doc(as("sara"), `friendships/${id}`), { status: "accepted", acceptedAt: serverTimestamp() }));
    await assertSucceeds(getDoc(doc(as("sara"), "publicProfiles/mallory")));
    await assertSucceeds(getDoc(doc(as("mallory"), "publicProfiles/sara")));
  });

  test("läsa och lista bara egna", async () => {
    await assertSucceeds(getDocs(query(collection(as("sara"), "friendships"), where("users", "array-contains", "sara"))));
    await assertFails(getDocs(query(collection(as("emma"), "friendships"), where("users", "array-contains", "sara"))));
    await assertFails(getDocs(collection(as("emma"), "friendships")));
    await assertSucceeds(getDoc(doc(as("sara"), `friendships/${pair("mallory", "sara")}`)));
    await assertSucceeds(getDoc(doc(as("emma"), `friendships/${pair("emma", "sara")}`))); // finns inte, egen
    await assertFails(getDoc(doc(as("emma"), `friendships/${pair("mallory", "sara")}`)));
  });

  test("båda kan radera, andra inte", async () => {
    await assertFails(deleteDoc(doc(as("emma"), `friendships/${pair("mallory", "sara")}`)));
    await assertSucceeds(deleteDoc(doc(as("sara"), `friendships/${pair("mallory", "sara")}`)));
  });
});
