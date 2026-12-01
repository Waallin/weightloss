import { trackMixpanelEvent, setMixpanelPeopleProperties } from "./mixpanel";
import { analyticsEvents } from "../constants/analytics";
import * as Notifications from "expo-notifications";
import { DAILY_NOTIFICATION_GROUP, planDailyNotifications } from "./dailyNotifications";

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
