/**
 * Vänstreak och dagens status. Rena funktioner utan beroenden (testas i tests/streak.test.mjs).
 *
 * Streaken är steg: antal dagar i rad med minst STEP_GOAL steg (samma mål som "Move daily").
 * Datumnycklar är lokala kalenderdagar, YYYY-MM-DD (samma som `getDateKey()`).
 */

/** Dagens stegmål, samma som `STEP_GOAL` i utils/goals.ts. */
export const STREAK_STEP_GOAL = 5000;

export type StepDay = {
  dateKey?: string;
  /** Steg från HealthKit */
  steps?: number;
  /** Steg som appen sparat i dagdokumentet (`days/{dateKey}.progress.steps`) */
  progress?: { steps?: number };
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

export const stepsOf = (day?: StepDay | null): number =>
  Math.max(day?.steps ?? 0, day?.progress?.steps ?? 0);

/**
 * Steg per dag från flera källor (HealthKit och dagdokument). Högsta värdet per dag vinner.
 */
export const mergeStepDays = (...sources: StepDay[][]): Record<string, number> => {
  const byKey: Record<string, number> = {};
  for (const list of sources) {
    for (const d of list) {
      if (!d?.dateKey) continue;
      byKey[d.dateKey] = Math.max(byKey[d.dateKey] ?? 0, stepsOf(d));
    }
  }
  return byKey;
};

/**
 * Antal dagar i rad med minst `goal` steg, räknat bakåt från i dag om målet är nått i dag,
 * annars från i går (streaken lever tills dagen är slut).
 * `streakLastDay` är den senaste dagen som ingår, eller null om streaken är 0.
 */
export const computeStepStreak = (
  stepsByDay: Record<string, number>,
  todayKey: string,
  goal: number = STREAK_STEP_GOAL,
): { streak: number; streakLastDay: string | null } => {
  const hit = (key: string) => (stepsByDay[key] ?? 0) >= goal;
  const start = hit(todayKey) ? todayKey : shiftDateKey(todayKey, -1);
  let streak = 0;
  let key = start;
  while (hit(key)) {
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
  /** `done` = stegmålet nått i dag */
  todayStatus?: "done" | "none";
  stepsToday?: number;
  stepsConnected?: boolean;
  utcOffsetMin?: number;
};

export type VisibleFriendState = {
  streak: number;
  /** Stegmålet nått i dag (vännens dag) */
  goalDone: boolean;
  /** Vännens steg i dag, 0 om vännen inte öppnat appen sedan dagbytet */
  stepsToday: number;
  stepsConnected: boolean;
};

/**
 * Det som visas för en vän: streak, dagens steg och om målet är nått (vännens egen dag).
 * Har vännen inte öppnat appen sedan dagbytet visas 0 steg, och en streak som slutade
 * före i går visas som 0.
 */
export const visibleFriendState = (
  stats: FriendStats | null | undefined,
  now: number = Date.now(),
): VisibleFriendState => {
  if (!stats) return { streak: 0, goalDone: false, stepsToday: 0, stepsConnected: false };
  const friendToday = dateKeyAtOffset(stats.utcOffsetMin ?? 0, now);
  const sameDay = stats.todayKey === friendToday;
  const alive =
    !!stats.streakLastDay &&
    (stats.streakLastDay === friendToday || stats.streakLastDay === shiftDateKey(friendToday, -1));
  return {
    streak: alive ? Math.max(0, Math.floor(stats.streak ?? 0)) : 0,
    goalDone: sameDay && stats.todayStatus === "done",
    stepsToday: sameDay ? Math.max(0, Math.floor(stats.stepsToday ?? 0)) : 0,
    stepsConnected: stats.stepsConnected !== false,
  };
};

/** Dagar i rad som båda har nått stegmålet (den kortaste av de två levande streakarna). */
export const jointStreak = (a: number, b: number): number => Math.max(0, Math.min(a, b));

/** Gemensam streak visas först från två dagar. */
export const JOINT_STREAK_MIN = 2;

/** Skriv om profilen först när stegen ändrats så här mycket (eller något annat ändrats). */
export const STEPS_WRITE_STEP = 250;
