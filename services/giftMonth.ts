import { Share } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { analyticsEvents } from "../constants/analytics";
import { externalLinks } from "../constants/links";
import { trackMixpanelEvent } from "./mixpanel";

/** Var användaren kom in till gåvovyn. */
export type GiftMonthSource = "settings" | "notification" | "home";

/** Satt när användaren har delat gåvan; hemskärmskortet visas då inte mer. */
export const GIFT_MONTH_SHARED_KEY = "giftMonth:sharedAt";

const buildMessage = () =>
  `I've been using Kudoo to lose weight without counting calories – here's a free month on me 🎁 ${externalLinks.giftMonthRedeem}`;

/**
 * Öppnar iOS delningsmeny med Apple-erbjudandekoden (1 gratis månad).
 * Loggar ett event per tryck: completed = true om något valdes i menyn
 * (iOS säger inte om meddelandet faktiskt skickades), false om den avbröts.
 * Returnerar completed.
 */
export const shareGiftMonth = async (source: GiftMonthSource): Promise<boolean> => {
  try {
    const result = await Share.share({ message: buildMessage() });
    const completed = result.action === Share.sharedAction;
    if (completed) void AsyncStorage.setItem(GIFT_MONTH_SHARED_KEY, String(Date.now())).catch(() => {});
    void trackMixpanelEvent(analyticsEvents.giftMonthShared, {
      source,
      completed,
      ...(completed && result.activityType ? { activity_type: result.activityType } : {}),
    });
    return completed;
  } catch (error) {
    console.log("Error sharing gift month:", error);
    return false;
  }
};

/** data.target på notisen; App.tsx öppnar gåvovyn när någon trycker på den. */
export const GIFT_MONTH_NOTIFICATION_TARGET = "gift_month";

const NOTIFICATION_ID = "gift_month_nudge";
/** Tidpunkt (ms) då notisen ska visas, sparad när provperioden startar. */
const NOTIFY_AT_KEY = "giftMonth:notifyAt";
/** Satt när notisen är schemalagd, så att den bara skickas en gång. */
const SCHEDULED_KEY = "giftMonth:notificationScheduled";
// Tidig kväll, när man har tid att skriva till en vän.
const NUDGE_HOUR = 18;
const NUDGE_MINUTE = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Nästa dag kl 18:30 räknat från `from`. */
const nextDayAtNudgeTime = (from: number) => {
  const date = new Date(from + DAY_MS);
  date.setHours(NUDGE_HOUR, NUDGE_MINUTE, 0, 0);
  return date.getTime();
};

/**
 * Schemalägger gåvonotisen om den är planerad och inte redan schemalagd.
 * Saknas notisbehörighet görs inget, och nästa appstart försöker igen.
 * Har tiden redan passerat (behörigheten kom senare) blir det nästa dag kl 18:30.
 */
export const scheduleGiftMonthNotificationIfDue = async () => {
  try {
    const [notifyAtRaw, scheduled] = await Promise.all([
      AsyncStorage.getItem(NOTIFY_AT_KEY),
      AsyncStorage.getItem(SCHEDULED_KEY),
    ]);
    if (!notifyAtRaw || scheduled) return;
    const { granted } = await Notifications.getPermissionsAsync();
    if (!granted) return;

    const now = Date.now();
    let notifyAt = Number(notifyAtRaw);
    if (!Number.isFinite(notifyAt) || notifyAt <= now) notifyAt = nextDayAtNudgeTime(now);

    await Notifications.scheduleNotificationAsync({
      identifier: NOTIFICATION_ID,
      content: {
        title: "Losing weight is more fun together 💚",
        body: "Give a friend their first month of Kudoo free 🎁",
        data: { target: GIFT_MONTH_NOTIFICATION_TARGET },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(notifyAt),
      },
    });
    await AsyncStorage.setItem(SCHEDULED_KEY, String(notifyAt));
  } catch (error) {
    console.log("Error scheduling gift month notification:", error);
  }
};

/**
 * Anropas när provperioden startar: planerar gåvonotisen till dagen efter
 * kl 18:30 och schemalägger den direkt om notiser är tillåtna.
 */
export const planGiftMonthNotificationAfterTrialStart = async () => {
  try {
    if (await AsyncStorage.getItem(NOTIFY_AT_KEY)) return;
    await AsyncStorage.setItem(NOTIFY_AT_KEY, String(nextDayAtNudgeTime(Date.now())));
    await scheduleGiftMonthNotificationIfDue();
  } catch (error) {
    console.log("Error planning gift month notification:", error);
  }
};
