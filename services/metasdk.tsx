import { Platform } from "react-native";
import { AppEventsLogger, Settings } from "react-native-fbsdk-next";
import * as TrackingTransparency from "expo-tracking-transparency";

/**
 * askForTracking: ATT-frågan ställs först i andra sessionen, inne i appen efter onboardingen och
 * betalväggen (App.tsx). Annars används bara ett svar som redan finns.
 */
export const initializeMetaTracking = async ({ askForTracking = false } = {}) => {
  if (Platform.OS === "ios") {
    const { status } = await TrackingTransparency.getTrackingPermissionsAsync();

    let granted = status === "granted";
    if (status === "undetermined" && askForTracking) {
      const { status: newStatus } =
        await TrackingTransparency.requestTrackingPermissionsAsync();
      granted = newStatus === "granted";
    }

    await Settings.setAdvertiserTrackingEnabled(granted);
    Settings.setAdvertiserIDCollectionEnabled(granted);
  } else {
    Settings.setAdvertiserIDCollectionEnabled(true);
  }
};

export const logMetaEvent = async (event: string, properties?: any) => {
  AppEventsLogger.logEvent(event, properties);
};