import type { Friendship, PublicProfile } from "../../../services/friends";
import { otherName, otherUid } from "../../../services/friends";
import { JOINT_STREAK_MIN, jointStreak, visibleFriendState } from "../../../utils/streak";

export type FriendView = {
  friendship: Friendship;
  uid: string;
  name: string;
  color?: string;
  streak: number;
  loggedToday: boolean;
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
        loggedToday: state.loggedToday,
        joint: jointStreak(mine.streak, state.streak),
      };
    })
    .sort((a, b) => b.streak - a.streak || a.name.localeCompare(b.name));
};

/** Vännen med längst gemensam streak (minst två dagar), för raden under hemskärmens vänner. */
export const bestJoint = (views: FriendView[]) =>
  views.filter((v) => v.joint >= JOINT_STREAK_MIN).sort((a, b) => b.joint - a.joint)[0] ?? null;

export const jointLine = (v: FriendView) =>
  `You and ${v.name} have both logged ${v.joint} days in a row 🔥`;

export const daysWord = (n: number) => (n === 1 ? "day" : "days");
