/**
 * Håller vänlistan levande och den egna publika profilen uppdaterad.
 * Körs från hemskärmen, som alltid är monterad i appen.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../services/firebaseConfig";
import {
  buildStats,
  otherUid,
  subscribeFriendProfile,
  subscribeFriendships,
  subscribeMyProfile,
  updateProfileStats,
} from "../services/friends";
import useFriendsStore from "../stores/useFriendsStore";
import { analyticsEvents } from "../constants/analytics";
import {
  registerMixpanelSuperProperties,
  setMixpanelPeopleOnce,
  setMixpanelPeopleProperties,
  trackMixpanelEvent,
} from "../services/mixpanel";
import { setRevenueCatAttributes } from "../services/revenuecat";
import { getDailySteps } from "../services/healthkit";
import type { StepDay } from "../utils/streak";
import { toMillis } from "../utils/toMillis";

/** Vänskaper som redan loggats som friend_added på den här enheten. */
export const FRIEND_ADDED_TRACKED_KEY = "friends:addedTracked";
const RECENT_MS = 2 * 24 * 60 * 60 * 1000;

export const markFriendAddedTracked = async (id: string) => {
  try {
    const raw = await AsyncStorage.getItem(FRIEND_ADDED_TRACKED_KEY);
    const ids: string[] = raw ? JSON.parse(raw) : [];
    if (!ids.includes(id)) await AsyncStorage.setItem(FRIEND_ADDED_TRACKED_KEY, JSON.stringify([...ids, id]));
  } catch {}
};

const wasTracked = async (id: string) => {
  try {
    const raw = await AsyncStorage.getItem(FRIEND_ADDED_TRACKED_KEY);
    return raw ? (JSON.parse(raw) as string[]).includes(id) : false;
  } catch {
    return false;
  }
};

const useAuthUid = () => {
  const [uid, setUid] = useState<string | null>(auth.currentUser?.uid ?? null);
  useEffect(() => onAuthStateChanged(auth, (u) => setUid(u?.uid ?? null)), []);
  return uid;
};

export const useFriendsSync = ({
  days,
  daysLoaded,
  stepsToday,
  stepsConnected,
  daysSinceSignup,
}: {
  /** Appens dagdokument (progress.steps), laddas om när hemskärmen får fokus */
  days: StepDay[];
  daysLoaded: boolean;
  /** Levande steg i dag från HealthKit */
  stepsToday: number;
  stepsConnected: boolean;
  daysSinceSignup?: number;
}) => {
  const uid = useAuthUid();
  const { myProfile, friendships, setMyProfile, setFriendships, setProfile, pruneProfiles, reset } =
    useFriendsStore();

  // Egen profil och vänskaper
  useEffect(() => {
    if (!uid) {
      reset();
      return;
    }
    const unsubProfile = subscribeMyProfile(uid, setMyProfile);
    const unsubFriendships = subscribeFriendships(uid, setFriendships);
    return () => {
      unsubProfile();
      unsubFriendships();
    };
  }, [uid]);

  // En lyssnare per accepterad vän
  const friendUids = useMemo(
    () =>
      uid
        ? friendships
            .filter((f) => f.status === "accepted")
            .map((f) => otherUid(f, uid))
            .sort()
        : [],
    [friendships, uid],
  );
  const friendKey = friendUids.join(",");
  useEffect(() => {
    pruneProfiles(friendUids);
    const unsubs = friendUids.map((friend) => subscribeFriendProfile(friend, (p) => setProfile(friend, p)));
    return () => unsubs.forEach((u) => u());
  }, [friendKey]);

  // Stegen per dag bakåt från HealthKit, hämtas om varje gång dagdokumenten laddats om
  const [healthDays, setHealthDays] = useState<StepDay[] | null>(null);
  useEffect(() => {
    if (!daysLoaded || !myProfile) return;
    let cancelled = false;
    getDailySteps().then((list) => {
      if (!cancelled) setHealthDays(list);
    });
    return () => {
      cancelled = true;
    };
  }, [days, daysLoaded, !!myProfile]);

  // Egen steg-streak och dagens steg
  const stats = useMemo(() => {
    if (!daysLoaded || healthDays == null) return null;
    return buildStats({ days, healthDays, stepsToday, stepsConnected });
  }, [days, daysLoaded, healthDays, stepsToday, stepsConnected]);

  useEffect(() => {
    if (!myProfile || !stats) return;
    updateProfileStats(myProfile, stats).catch((error) =>
      console.log("Could not update friend profile:", error),
    );
  }, [myProfile, stats]);

  // Mixpanel/RevenueCat: antal vänner, och friend_added för den som skickade förfrågan
  const acceptedCount = friendUids.length;
  const lastCountRef = useRef<number | null>(null);
  useEffect(() => {
    if (!uid || lastCountRef.current === acceptedCount) return;
    lastCountRef.current = acceptedCount;
    const hasFriend = acceptedCount > 0;
    void setMixpanelPeopleProperties({ friends_count: acceptedCount, has_friend: hasFriend });
    void registerMixpanelSuperProperties({ has_friend: hasFriend });
    if (hasFriend) void setMixpanelPeopleOnce({ first_friend_at: new Date().toISOString() });
    void setRevenueCatAttributes({ has_friend: String(hasFriend), friends_count: String(acceptedCount) });
  }, [uid, acceptedCount]);

  useEffect(() => {
    if (!uid) return;
    const mine = friendships.filter((f) => f.status === "accepted" && f.requestedBy === uid);
    (async () => {
      for (const f of mine) {
        if (await wasTracked(f.id)) continue;
        await markFriendAddedTracked(f.id);
        const acceptedMs = toMillis(f.acceptedAt);
        if (acceptedMs != null && Date.now() - acceptedMs > RECENT_MS) continue; // gammal, t.ex. ny enhet
        void trackMixpanelEvent(analyticsEvents.friendAdded, {
          role: "requester",
          friends_count: acceptedCount,
          ...(daysSinceSignup != null ? { days_since_signup: daysSinceSignup } : {}),
        });
      }
    })();
  }, [friendships, uid]);
};
