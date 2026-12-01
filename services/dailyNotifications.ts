// Dagliga påminnelser (lunch, promenad, kväll). Ren logik utan expo-beroenden så att den går att testa.
// Skickas bara till den som släpps förbi paywall-spärren (provperiod, Premium eller grandfathered).

export const DAILY_NOTIFICATION_GROUP = "daily_notifications";
export const ACTIVE_NOTIFICATION_DAYS = 3;

export const dailyNotifications = [
  {
    hour: 12,
    minute: 0,
    title: "Lunch time? 📸",
    body: "Snap your meal and see how it fits your daily points.",
  },
  {
    hour: 16,
    minute: 0,
    title: "A little walk? 🚶",
    body: "Every step counts. You're getting closer to your 5,000-step goal.",
  },
  {
    hour: 20,
    minute: 0,
    title: "How did today go? ✨",
    body: "Check your two goals and see how your day is shaping up.",
  },
];

export interface PlannedNotification {
  title: string;
  body: string;
  date: Date;
}

// Notiserna för de kommande dagarna, räknat från now. Tom lista om användaren inte är släppt förbi spärren.
export function planDailyNotifications(now: Date, allowed: boolean): PlannedNotification[] {
  if (!allowed) return [];
  const planned: PlannedNotification[] = [];
  for (let day = 0; day < ACTIVE_NOTIFICATION_DAYS; day++) {
    for (const item of dailyNotifications) {
      const date = new Date(now);
      date.setDate(now.getDate() + day);
      date.setHours(item.hour, item.minute, 0, 0);
      if (date <= now) continue;
      planned.push({ title: item.title, body: item.body, date });
    }
  }
  return planned;
}
