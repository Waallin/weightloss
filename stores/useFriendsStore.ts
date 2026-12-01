import { create } from "zustand";
import type { Friendship, PublicProfile } from "../services/friends";

export interface FriendsState {
  /** undefined = laddar, null = har inte skapat vänkod än */
  myProfile: PublicProfile | null | undefined;
  friendships: Friendship[];
  /** Vänners profiler per uid. null = kan inte läsas (t.ex. nyss borttagen). */
  profiles: Record<string, PublicProfile | null>;
  setMyProfile: (p: PublicProfile | null | undefined) => void;
  setFriendships: (list: Friendship[]) => void;
  setProfile: (uid: string, p: PublicProfile | null) => void;
  pruneProfiles: (keep: string[]) => void;
  reset: () => void;
}

const useFriendsStore = create<FriendsState>((set) => ({
  myProfile: undefined,
  friendships: [],
  profiles: {},
  setMyProfile: (myProfile) => set({ myProfile }),
  setFriendships: (friendships) => set({ friendships }),
  setProfile: (uid, p) => set((s) => ({ profiles: { ...s.profiles, [uid]: p } })),
  pruneProfiles: (keep) =>
    set((s) => ({
      profiles: Object.fromEntries(Object.entries(s.profiles).filter(([uid]) => keep.includes(uid))),
    })),
  reset: () => set({ myProfile: undefined, friendships: [], profiles: {} }),
}));

export default useFriendsStore;
