/**
 * Vänstreak och dagens status. Rena funktioner utan beroenden (testas i tests/streak.test.mjs).
 *
 * Datumnycklar är lokala kalenderdagar, YYYY-MM-DD (samma som `getDateKey()`).
 * En dag räknas som loggad när minst en måltid är loggad (`points.used > 0`).
 */

export type StreakDay = {
  dateKey?: string;
  points?: { used?: number };
};

/** Lokal kalenderdag som YYYY-MM-DD. */
export const localDateKey = (date: Date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

/** Flyttar en datumnyckel ett antal dagar (oberoende av tidszon och sommartid). */
export const shiftDateKey = (key: string, days: number): string => {
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
};

/** Minuter före/efter UTC för enhetens tidszon just nu (Sverige vintertid = 60). */
export const utcOffsetMinutes = (date: Date = new Date()): number => -date.getTimezoneOffset();

export const isLoggedDay = (day?: StreakDay | null): boolean => (day?.points?.used ?? 0) > 0;

/**
 * Antal dagar i rad med minst en loggad måltid, räknat bakåt från i dag om i dag är loggad,
 * annars från i går (streaken lever tills dagen är slut).
 * `streakLastDay` är den senaste dagen som ingår, eller null om streaken är 0.
 */
export const computeStreak = (
  days: StreakDay[],
  todayKey: string,
): { streak: number; streakLastDay: string | null } => {
  const logged = new Set(days.filter(isLoggedDay).map((d) => d.dateKey).filter(Boolean) as string[]);
  const start = logged.has(todayKey) ? todayKey : shiftDateKey(todayKey, -1);
  let streak = 0;
  let key = start;
  while (logged.has(key)) {
    streak += 1;
    key = shiftDateKey(key, -1);
  }
  return { streak, streakLastDay: streak > 0 ? start : null };
};

/** Vännens lokala datum just nu, utifrån tidszonen vännen senast sparade. */
export const dateKeyAtOffset = (utcOffsetMin: number, now: number = Date.now()): string =>
  new Date(now + utcOffsetMin * 60_000).toISOString().slice(0, 10);

export type FriendStats = {
  streak?: number;
  streakLastDay?: string | null;
  todayKey?: string;
  todayStatus?: "logged" | "none";
  utcOffsetMin?: number;
};

/**
 * Det som visas för en vän: streak och om vännen har loggat i dag (vännens egen dag).
 * Har vännen inte öppnat appen sedan dagbytet gäller ⏳, och en streak som slutade
 * före i går visas som 0.
 */
export const visibleFriendState = (
  stats: FriendStats | null | undefined,
  now: number = Date.now(),
): { streak: number; loggedToday: boolean } => {
  if (!stats) return { streak: 0, loggedToday: false };
  const friendToday = dateKeyAtOffset(stats.utcOffsetMin ?? 0, now);
  const loggedToday = stats.todayKey === friendToday && stats.todayStatus === "logged";
  const alive =
    !!stats.streakLastDay &&
    (stats.streakLastDay === friendToday || stats.streakLastDay === shiftDateKey(friendToday, -1));
  return { streak: alive ? Math.max(0, Math.floor(stats.streak ?? 0)) : 0, loggedToday };
};

/** Dagar i rad som båda har loggat (den kortaste av de två levande streakarna). */
export const jointStreak = (a: number, b: number): number => Math.max(0, Math.min(a, b));

/** Gemensam streak visas först från två dagar. */
export const JOINT_STREAK_MIN = 2;
