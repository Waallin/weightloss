/**
 * Vänner: vänkod, publik profil (namn, streak, dagens status) och vänskaper.
 * Allt nycklas på Firebase-uid (auth.currentUser), inte på kontots dokument-id.
 * Reglerna finns i firebase/firestore.rules.
 */
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from "firebase/firestore";
import { auth, database } from "./firebaseConfig";
import {
  avatarColorFor,
  cleanName,
  friendshipId,
  makeFriendCode,
} from "../utils/friendCode";
import {
  STEPS_WRITE_STEP,
  STREAK_STEP_GOAL,
  computeStepStreak,
  localDateKey,
  mergeStepDays,
  utcOffsetMinutes,
  type StepDay,
} from "../utils/streak";

export const MAX_FRIENDS = 50;

export type PublicProfile = {
  name: string;
  avatarColor?: string;
  friendCode: string;
  streak: number;
  streakLastDay?: string | null;
  todayKey: string;
  /** `done` = stegmålet (5 000) nått i dag */
  todayStatus: "done" | "none";
  stepsToday: number;
  stepsConnected: boolean;
  utcOffsetMin: number;
  updatedAt?: any;
};

export type Friendship = {
  id: string;
  users: [string, string];
  status: "pending" | "accepted";
  requestedBy: string;
  requesterName: string;
  recipientName: string;
  createdAt?: any;
  acceptedAt?: any;
};

export type ProfileStats = Pick<
  PublicProfile,
  "streak" | "streakLastDay" | "todayKey" | "todayStatus" | "stepsToday" | "stepsConnected" | "utcOffsetMin"
>;

export const myUid = () => auth.currentUser?.uid ?? null;

const profileRef = (uid: string) => doc(database, "publicProfiles", uid);
const codeRef = (code: string) => doc(database, "friendCodes", code);
const friendshipRef = (id: string) => doc(database, "friendships", id);

/** Den andra personen i en vänskap. */
export const otherUid = (f: Pick<Friendship, "users">, me: string) =>
  f.users[0] === me ? f.users[1] : f.users[0];

/** Namnet på den andra personen, som det stod när förfrågan skickades. */
export const otherName = (f: Friendship, me: string) =>
  f.requestedBy === me ? f.recipientName : f.requesterName;

/**
 * Steg-streak och dagens steg. Historiken kommer från HealthKit (`healthDays`) och från
 * appens dagdokument (`days`), dagens steg från den levande HealthKit-räkningen.
 * Vikt, mat och poäng lämnar aldrig telefonen.
 */
export const buildStats = ({
  days,
  healthDays,
  stepsToday,
  stepsConnected,
}: {
  days: StepDay[];
  healthDays: StepDay[];
  stepsToday: number;
  stepsConnected: boolean;
}): ProfileStats => {
  const todayKey = localDateKey();
  const today = Math.max(0, Math.round(stepsToday));
  const byDay = mergeStepDays(days, healthDays, [{ dateKey: todayKey, steps: today }]);
  const { streak, streakLastDay } = computeStepStreak(byDay, todayKey);
  const steps = byDay[todayKey] ?? 0;
  return {
    streak,
    streakLastDay,
    todayKey,
    todayStatus: steps >= STREAK_STEP_GOAL ? "done" : "none",
    stepsToday: steps,
    stepsConnected,
    utcOffsetMin: utcOffsetMinutes(),
  };
};

/**
 * Skapar vänkod och publik profil första gången. Försöker igen om koden redan är tagen
 * (reglerna nekar att skriva över någon annans kod).
 */
export const createFriendIdentity = async (rawName: string, stats: ProfileStats): Promise<PublicProfile> => {
  const uid = myUid();
  if (!uid) throw new Error("no-session");
  const name = cleanName(rawName);
  if (!name) throw new Error("invalid-name");

  let friendCode: string | null = null;
  for (let attempt = 0; attempt < 6 && !friendCode; attempt++) {
    const candidate = makeFriendCode(name);
    const existing = await getDoc(codeRef(candidate));
    if (existing.exists()) continue;
    try {
      await setDoc(codeRef(candidate), { uid, name, createdAt: serverTimestamp() });
      friendCode = candidate;
    } catch {
      // Någon hann före med samma kod – nytt försök
    }
  }
  if (!friendCode) throw new Error("no-code");

  const profile: PublicProfile = {
    name,
    avatarColor: avatarColorFor(uid),
    friendCode,
    ...stats,
  };
  await setDoc(profileRef(uid), { ...profile, updatedAt: serverTimestamp() });
  return profile;
};

/** Uppdaterar streak och dagens status. Gör inget om inget ändrats. */
export const updateProfileStats = async (current: PublicProfile, stats: ProfileStats) => {
  const uid = myUid();
  if (!uid) return;
  // Stegen ändras hela tiden: skriv bara när de flyttat sig minst STEPS_WRITE_STEP
  const changed =
    current.streak !== stats.streak ||
    (current.streakLastDay ?? null) !== (stats.streakLastDay ?? null) ||
    current.todayKey !== stats.todayKey ||
    current.todayStatus !== stats.todayStatus ||
    current.stepsConnected !== stats.stepsConnected ||
    current.utcOffsetMin !== stats.utcOffsetMin ||
    Math.abs((current.stepsToday ?? 0) - stats.stepsToday) >= STEPS_WRITE_STEP;
  if (!changed) return;
  await updateDoc(profileRef(uid), { ...stats, updatedAt: serverTimestamp() });
};

export const updateMyName = async (current: PublicProfile, rawName: string) => {
  const uid = myUid();
  const name = cleanName(rawName);
  if (!uid || !name || name === current.name) return;
  await updateDoc(profileRef(uid), { name, updatedAt: serverTimestamp() });
  await updateDoc(codeRef(current.friendCode), { name }).catch(() => {});
};

export type CodeLookup =
  | { ok: true; uid: string; name: string }
  | { ok: false; reason: "not_found" | "own_code" };

export const lookupFriendCode = async (code: string): Promise<CodeLookup> => {
  const snap = await getDoc(codeRef(code));
  if (!snap.exists()) return { ok: false, reason: "not_found" };
  const data = snap.data() as { uid: string; name: string };
  if (data.uid === myUid()) return { ok: false, reason: "own_code" };
  return { ok: true, uid: data.uid, name: data.name };
};

export type RequestResult = "sent" | "accepted" | "already_friends" | "already_requested";

/**
 * Skickar en vänförfrågan. Har den andra redan skickat en till mig blir vi vänner direkt.
 */
export const sendFriendRequest = async (
  target: { uid: string; name: string },
  myName: string,
): Promise<RequestResult> => {
  const uid = myUid();
  if (!uid) throw new Error("no-session");
  const id = friendshipId(uid, target.uid);
  const existing = await getDoc(friendshipRef(id));
  if (existing.exists()) {
    const f = existing.data() as Friendship;
    if (f.status === "accepted") return "already_friends";
    if (f.requestedBy === uid) return "already_requested";
    await acceptFriendRequest(id);
    return "accepted";
  }
  await setDoc(friendshipRef(id), {
    users: [uid, target.uid].sort(),
    status: "pending",
    requestedBy: uid,
    requesterName: myName,
    recipientName: target.name,
    createdAt: serverTimestamp(),
  });
  return "sent";
};

export const acceptFriendRequest = async (id: string) => {
  await updateDoc(friendshipRef(id), { status: "accepted", acceptedAt: serverTimestamp() });
};

/** Neka, dra tillbaka eller ta bort vän. */
export const removeFriendship = async (id: string) => {
  await deleteDoc(friendshipRef(id));
};

export const subscribeMyProfile = (uid: string, onChange: (p: PublicProfile | null) => void): Unsubscribe =>
  onSnapshot(
    profileRef(uid),
    (snap) => onChange(snap.exists() ? (snap.data() as PublicProfile) : null),
    () => onChange(null),
  );

export const subscribeFriendships = (uid: string, onChange: (list: Friendship[]) => void): Unsubscribe =>
  onSnapshot(
    query(collection(database, "friendships"), where("users", "array-contains", uid)),
    (snap) => onChange(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Friendship, "id">) }))),
    (error) => console.log("Friendships listener error:", error),
  );

/** Lyssnar på en väns profil. Nekas läsningen (vänskapen borttagen) blir den null. */
export const subscribeFriendProfile = (uid: string, onChange: (p: PublicProfile | null) => void): Unsubscribe =>
  onSnapshot(
    profileRef(uid),
    (snap) => onChange(snap.exists() ? (snap.data() as PublicProfile) : null),
    () => onChange(null),
  );

/** Raderar vänkod, publik profil och alla vänskaper. Anropas när kontot raderas. */
export const deleteFriendData = async () => {
  const uid = myUid();
  if (!uid) return;
  try {
    const snap = await getDocs(query(collection(database, "friendships"), where("users", "array-contains", uid)));
    await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
    const profile = await getDoc(profileRef(uid));
    const code = profile.exists() ? (profile.data() as PublicProfile).friendCode : null;
    if (code) await deleteDoc(codeRef(code)).catch(() => {});
    await deleteDoc(profileRef(uid)).catch(() => {});
  } catch (error) {
    console.log("Could not delete friend data:", error);
  }
};
