// Notiser till den som stannat vid betalväggen: en påminnelse dag 1 och ett erbjudande dag 4
// (1 månad gratis via Apple-erbjudandekod). Ren logik utan expo-beroenden så att den går att testa.

export const PAYWALL_NUDGE_GROUP = "paywall_nudges";
export const APP_STORE_ID = "6761327514";
// Koden skapas i App Store Connect. Kan bytas utan ny build via config/app.comebackOfferCode.
export const DEFAULT_COMEBACK_OFFER_CODE = "COMEBACK";

export const REMINDER_DAY = 1;
export const OFFER_DAY = 4;
// Inga notiser före 09:00 eller efter 20:30
const EARLIEST_MINUTES = 9 * 60;
const LATEST_MINUTES = 20 * 60 + 30;

export type PaywallNudgeTarget = "paywall" | "offer";
export type PaywallNudgeId = "paywall_day1" | "paywall_offer_day4";

export interface FirstMeal {
  title: string;
  points: number;
}

export interface PlannedNudge {
  id: PaywallNudgeId;
  target: PaywallNudgeTarget;
  title: string;
  body: string;
  date: Date;
}

export function offerRedeemUrl(code: string): string {
  return `https://apps.apple.com/redeem?ctx=offercodes&id=${APP_STORE_ID}&code=${encodeURIComponent(code)}`;
}

export function resolveOfferCode(config: any): string {
  const code = typeof config?.comebackOfferCode === "string" ? config.comebackOfferCode.trim() : "";
  return code || DEFAULT_COMEBACK_OFFER_CODE;
}

// Senaste skannade/loggade måltiden från dagens lista, eller null
export function pickFirstMeal(todayDiet: any): FirstMeal | null {
  if (!Array.isArray(todayDiet)) return null;
  for (let i = todayDiet.length - 1; i >= 0; i--) {
    const entry = todayDiet[i];
    const title = typeof entry?.title === "string" ? entry.title.trim() : "";
    const points = Number(entry?.points);
    if (title && Number.isFinite(points)) return { title, points: Math.round(points) };
  }
  return null;
}

function shorten(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

// Samma klockslag som användaren var i appen, inom 09:00–20:30
function atNudgeTime(base: Date, daysAhead: number): Date {
  const minutes = Math.min(
    LATEST_MINUTES,
    Math.max(EARLIEST_MINUTES, base.getHours() * 60 + base.getMinutes()),
  );
  const date = new Date(base);
  date.setDate(base.getDate() + daysAhead);
  date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return date;
}

export function reminderCopy(firstMeal: FirstMeal | null): { title: string; body: string } {
  if (firstMeal) {
    const points = `${firstMeal.points} ${firstMeal.points === 1 ? "point" : "points"}`;
    return {
      title: `Your ${shorten(firstMeal.title.toLowerCase(), 28)} was ${points} 🍽️`,
      body: "Want to see how a whole day could look? Your plan is ready when you are.",
    };
  }
  return {
    title: "Your plan is ready 📸",
    body: "No calorie counting. Just snap your plate and Kudoo does the rest.",
  };
}

export const OFFER_COPY = {
  title: "Your first month is on us 🎁",
  body: "Start Kudoo Premium with a free month. Tap to claim it.",
};

export function planPaywallNudges(
  now: Date,
  firstMeal: FirstMeal | null,
  offersEnabled: boolean,
): PlannedNudge[] {
  const planned: PlannedNudge[] = [
    {
      id: "paywall_day1",
      target: "paywall",
      ...reminderCopy(firstMeal),
      date: atNudgeTime(now, REMINDER_DAY),
    },
  ];
  if (offersEnabled) {
    planned.push({
      id: "paywall_offer_day4",
      target: "offer",
      ...OFFER_COPY,
      date: atNudgeTime(now, OFFER_DAY),
    });
  }
  return planned;
}
