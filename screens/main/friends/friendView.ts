import type { Friendship, PublicProfile } from "../../../services/friends";
import { otherName, otherUid } from "../../../services/friends";
import { JOINT_STREAK_MIN, jointStreak, visibleFriendState } from "../../../utils/streak";
import { toMillis } from "../../../utils/toMillis";

export type FriendView = {
  friendship: Friendship;
  uid: string;
  name: string;
  color?: string;
  /** Dagar i rad med minst 5 000 steg */
  streak: number;
  /** Stegmålet nått i dag */
  goalDone: boolean;
  stepsToday: number;
  stepsConnected: boolean;
  /** När vännens steg senast skickades (ms), för "Updated 14:05" */
  updatedAtMs: number | null;
  joint: number;
};

/** Accepterade vänner med det som får visas, sorterade på streak. */
export const buildFriendViews = (
  friendships: Friendship[],
  profiles: Record<string, PublicProfile | null>,
  me: string,
  myProfile: PublicProfile | null | undefined,
  now: number = Date.now(),
): FriendView[] => {
  const mine = visibleFriendState(myProfile ?? null, now);
  return friendships
    .filter((f) => f.status === "accepted")
    .map((f) => {
      const uid = otherUid(f, me);
      const profile = profiles[uid] ?? null;
      const state = visibleFriendState(profile, now);
      return {
        friendship: f,
        uid,
        name: profile?.name ?? otherName(f, me),
        color: profile?.avatarColor,
        streak: state.streak,
        goalDone: state.goalDone,
        stepsToday: state.stepsToday,
        stepsConnected: state.stepsConnected,
        updatedAtMs: toMillis(profile?.updatedAt),
        joint: jointStreak(mine.streak, state.streak),
      };
    })
    .sort((a, b) => b.streak - a.streak || b.stepsToday - a.stepsToday || a.name.localeCompare(b.name));
};

/** Vännen med längst gemensam streak (minst två dagar), för raden under hemskärmens vänner. */
export const bestJoint = (views: FriendView[]) =>
  views.filter((v) => v.joint >= JOINT_STREAK_MIN).sort((a, b) => b.joint - a.joint)[0] ?? null;

export const jointLine = (v: FriendView) =>
  `You and ${v.name} have both hit 5,000 steps ${v.joint} days in a row 🔥`;

export const daysWord = (n: number) => (n === 1 ? "day" : "days");

export const formatSteps = (n: number) => Math.round(n).toLocaleString("en-US");

/** Kort form för raden på hemskärmen: 840, 3.2k, 12k */
export const shortSteps = (n: number) =>
  n < 1000 ? String(Math.round(n)) : n < 10_000 ? `${(Math.floor(n / 100) / 10).toFixed(1)}k` : `${Math.floor(n / 1000)}k`;

/** "Updated 14:05" i dag, annars "Updated Mon". */
export const updatedLabel = (ms: number | null, now: number = Date.now()) => {
  if (ms == null) return "";
  const d = new Date(ms);
  const sameDay = new Date(now).toDateString() === d.toDateString();
  return sameDay
    ? `Updated ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`
    : `Updated ${d.toLocaleDateString("en-US", { weekday: "short" })}`;
};
