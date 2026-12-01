/**
 * Notisen "ge en vän en gratis månad" (från gåvan i #15, nu en del av vänner):
 * dagen efter att provperioden startar kl 18:30. Tryck öppnar Friends-skärmen.
 * Skickas en gång. Saknas notisbehörighet görs ett nytt försök vid nästa appstart.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";

/** data.target på notisen; App.tsx öppnar Friends när någon trycker på den. */
export const FRIEND_INVITE_NOTIFICATION_TARGET = "friend_invite";

const NOTIFICATION_ID = "friend_invite_nudge";
/** Tidpunkt (ms) då notisen ska visas, sparad när provperioden startar. */
const NOTIFY_AT_KEY = "friendInvite:notifyAt";
/** Satt när notisen är schemalagd, så att den bara skickas en gång. */
const SCHEDULED_KEY = "friendInvite:notificationScheduled";
// Tidig kväll, när man har tid att skriva till en vän.
const NUDGE_HOUR = 18;
const NUDGE_MINUTE = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Nästa dag kl 18:30 räknat från `from`. */
export const nextDayAtNudgeTime = (from: number) => {
  const date = new Date(from + DAY_MS);
  date.setHours(NUDGE_HOUR, NUDGE_MINUTE, 0, 0);
  return date.getTime();
};

/**
 * Schemalägger notisen om den är planerad och inte redan schemalagd.
 * Har tiden redan passerat (behörigheten kom senare) blir det nästa dag kl 18:30.
 */
export const scheduleFriendInviteNotificationIfDue = async () => {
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
        body: "Give a friend their first month free and follow each other's steps 🎁",
        data: { target: FRIEND_INVITE_NOTIFICATION_TARGET },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(notifyAt),
      },
    });
    await AsyncStorage.setItem(SCHEDULED_KEY, String(notifyAt));
  } catch (error) {
    console.log("Error scheduling friend invite notification:", error);
  }
};

/** Anropas när provperioden startar: planerar notisen till dagen efter kl 18:30. */
export const planFriendInviteNotificationAfterTrialStart = async () => {
  try {
    if (await AsyncStorage.getItem(NOTIFY_AT_KEY)) return;
    await AsyncStorage.setItem(NOTIFY_AT_KEY, String(nextDayAtNudgeTime(Date.now())));
    await scheduleFriendInviteNotificationIfDue();
  } catch (error) {
    console.log("Error planning friend invite notification:", error);
  }
};
