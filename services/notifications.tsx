import { trackMixpanelEvent, setMixpanelPeopleProperties } from "./mixpanel";
import { analyticsEvents } from "../constants/analytics";
import * as Notifications from "expo-notifications";
import { Linking } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DAILY_NOTIFICATION_GROUP, planDailyNotifications } from "./dailyNotifications";
import {
  PAYWALL_NUDGE_GROUP,
  offerRedeemUrl,
  planPaywallNudges,
  resolveOfferCode,
  type FirstMeal,
} from "./paywallNudges";

export const requestNotificationPermission = async () => {
  const { status } = await Notifications.requestPermissionsAsync();
  const granted = status === "granted";
  trackMixpanelEvent(analyticsEvents.notificationPermissionResult, {
    result: granted ? "granted" : "denied",
  });
  setMixpanelPeopleProperties({ notifications_enabled: granted });

  return granted;
};

export const getNotificationToken = async () => {
  try {
    const hasPermission = await requestNotificationPermission();
    if (!hasPermission) {
      throw new Error("Notification permissions saknas");
    }

    const token = await Notifications.getExpoPushTokenAsync();
    return token.data;
  } catch (error) {
    console.error("Fel vid hämtning av notification token:", error);
    throw error;
  }
};

// Konfigurera hur notifications ska hanteras när appen är öppen
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
    severity: "default",
  }),
});

// Tar alltid bort de schemalagda dagliga påminnelserna och lägger in nya bara om allowed
// (användaren är släppt förbi paywall-spärren) och notiser är tillåtna.
// Körs i tur och ordning så att två anrop nära varandra inte schemalägger dubbelt.
let scheduleQueue: Promise<void> = Promise.resolve();
export function scheduleActiveUserNotifications({ allowed }: { allowed: boolean }) {
  const run = scheduleQueue.then(() => rescheduleDailyNotifications(allowed));
  scheduleQueue = run.catch(() => {});
  return run;
}

async function rescheduleDailyNotifications(allowed: boolean) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const notification of scheduled) {
    if (notification.content.data?.group === DAILY_NOTIFICATION_GROUP) {
      await Notifications.cancelScheduledNotificationAsync(notification.identifier);
    }
  }
  if (!allowed) return;

  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return;

  for (const item of planDailyNotifications(new Date(), true)) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: item.title,
        body: item.body,
        data: { group: DAILY_NOTIFICATION_GROUP },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: item.date,
      },
    });
  }
}

// --- Betalväggen: påminnelse dag 1 och erbjudande dag 4 -------------------------------------

const OFFERS_OPT_OUT_KEY = "notifications:offersOptOut";
const PAYWALL_NUDGES_SCHEDULED_KEY = "paywallNudges:scheduledAt";

export async function getOffersEnabled(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(OFFERS_OPT_OUT_KEY)) !== "true";
  } catch {
    return true;
  }
}

// Växeln "Tips & offers". Av = schemalagda erbjudanden tas bort direkt.
export async function setOffersEnabled(enabled: boolean) {
  await AsyncStorage.setItem(OFFERS_OPT_OUT_KEY, enabled ? "false" : "true");
  setMixpanelPeopleProperties({ offers_opt_in: enabled });
  trackMixpanelEvent(analyticsEvents.notificationSettingsChanged, {
    setting: "tips_and_offers",
    enabled,
  });
  if (!enabled) await cancelPaywallNudges({ onlyOffers: true });
}

async function cancelGroup(group: string, filter?: (data: any) => boolean) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const notification of scheduled) {
    const data = notification.content.data as any;
    if (data?.group === group && (!filter || filter(data))) {
      await Notifications.cancelScheduledNotificationAsync(notification.identifier);
    }
  }
}

export async function cancelPaywallNudges({ onlyOffers = false } = {}) {
  await cancelGroup(PAYWALL_NUDGE_GROUP, onlyOffers ? (data) => data.target === "offer" : undefined);
}

// Schemaläggs en gång per installation, första gången betalväggen visas.
// Saknas notisbehörighet görs ett nytt försök nästa gång betalväggen visas.
export async function schedulePaywallNudgesOnce(firstMeal: FirstMeal | null) {
  if (await AsyncStorage.getItem(PAYWALL_NUDGES_SCHEDULED_KEY)) return;
  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return;

  const offersEnabled = await getOffersEnabled();
  await cancelPaywallNudges();
  const planned = planPaywallNudges(new Date(), firstMeal, offersEnabled);
  for (const nudge of planned) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: nudge.title,
        body: nudge.body,
        data: { group: PAYWALL_NUDGE_GROUP, id: nudge.id, target: nudge.target },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: nudge.date,
      },
    });
  }
  await AsyncStorage.setItem(PAYWALL_NUDGES_SCHEDULED_KEY, new Date().toISOString());
  trackMixpanelEvent(analyticsEvents.paywallNudgesScheduled, {
    count: planned.length,
    offer: offersEnabled,
    personalized: !!firstMeal,
  });
}

// Tryck på en notis från betalväggen. Erbjudandet öppnar Apples inlösensida med koden ifyllt.
export function handlePaywallNudgeTap(data: any, config: any, isPremium: boolean) {
  const target = data?.target === "offer" ? "offer" : "paywall";
  trackMixpanelEvent(analyticsEvents.notificationOpened, {
    group: PAYWALL_NUDGE_GROUP,
    notif_id: data?.id ?? "unknown",
    target,
    is_premium: isPremium,
  });
  if (target !== "offer" || isPremium) return;
  const code = resolveOfferCode(config);
  trackMixpanelEvent(analyticsEvents.offerCodeOpened, { code, source: "notification" });
  Linking.openURL(offerRedeemUrl(code)).catch((error) =>
    console.log("Could not open offer code:", error)
  );
}

// --- Provperioden: påminnelse innan den tar slut ---------------------------------------------
// Löftet på påminnelseskärmen i onboardingen ("We'll remind you before your free trial ends").
export const TRIAL_REMINDER_GROUP = "trial_reminder";

export async function scheduleTrialEndingReminder(expiresAt: Date | string | null | undefined) {
  try {
    if (!expiresAt) return;
    const end = new Date(expiresAt);
    if (Number.isNaN(end.getTime())) return;
    const { granted } = await Notifications.getPermissionsAsync();
    if (!granted) return;
    // Två dagar före slutet, men aldrig tidigare än en timme från nu (korta provperioder)
    const twoDaysBefore = end.getTime() - 2 * 24 * 60 * 60 * 1000;
    const date = new Date(Math.max(twoDaysBefore, Date.now() + 60 * 60 * 1000));
    if (date.getTime() >= end.getTime()) return;
    await cancelGroup(TRIAL_REMINDER_GROUP);
    const daysLeft = Math.max(1, Math.round((end.getTime() - date.getTime()) / (24 * 60 * 60 * 1000)));
    await Notifications.scheduleNotificationAsync({
      content: {
        title: daysLeft === 1 ? "Your free trial ends tomorrow" : `Your free trial ends in ${daysLeft} days`,
        body: "Kudoo Premium renews after that. You can cancel anytime in your Apple ID settings.",
        data: { group: TRIAL_REMINDER_GROUP },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date,
      },
    });
  } catch (error) {
    console.log("Could not schedule trial reminder:", error);
  }
}
