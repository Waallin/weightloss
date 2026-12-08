import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { TikTokEventName } from "react-native-tiktok-business-sdk";
import { setDocument } from "./firebase";
import { startAnonymousSession } from "./accounts";
import { identifyMixpanel, trackMixpanelEvent } from "./mixpanel";
import { linkRevenueCatToAccount } from "./premiumSync";
import { identifyAdPlatforms, refreshSuperProperties } from "./tracking";
import { logTikTokEvent } from "./tiktoksdk";
import { FIRST_DAY_GUIDE_STEP_KEY } from "./finishFirstDayGuide";
import { analyticsEvents } from "../constants/analytics";
import useUserStore from "../stores/useUserStore";

/**
 * Skapar ett anonymt konto med profilen från onboardingen (Apple kopplas på senare, "Save your progress").
 * Körs medan "Building your plan" visas. Notisbehörighet frågas inte här, utan på påminnelseskärmen.
 */
export async function createAnonymousAccount(profile: Record<string, unknown>) {
  const firebaseUser = await startAnonymousSession();
  const docId = firebaseUser.uid;
  const userObj = {
    ...(useUserStore.getState().user ?? {}),
    ...profile,
    profilePending: false,
    email: docId,
    ownerUid: docId,
    isAnonymous: true,
    createdAt: new Date(),
    lastActiveAt: new Date(),
    platform: Constants.platform?.ios ? "ios" : "android",
    version: Constants.expoConfig?.version || "",
    totalAppsOpen: 1,
  };
  const result = await setDocument("users", docId, userObj);
  if (!result) throw new Error("setDocument failed");

  await AsyncStorage.setItem("user", docId);
  useUserStore.getState().setUser(userObj);

  await identifyMixpanel(docId);
  await linkRevenueCatToAccount(docId);
  await refreshSuperProperties(userObj);
  await identifyAdPlatforms(docId);
  await trackMixpanelEvent(analyticsEvents.userRegistered, { anonymous: true });
  await logTikTokEvent(TikTokEventName.REGISTRATION);

  // Nya konton fortsätter i första dagens guide; "pending" gör att den återupptas vid appstart
  await AsyncStorage.setItem(FIRST_DAY_GUIDE_STEP_KEY, "pending");
  return userObj;
}
