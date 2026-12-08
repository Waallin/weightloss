import { formatLocalYmd, getDateKey, parseUserCreatedAt } from "./dateUtils";
import { STREAK_STEP_GOAL } from "./streak";

/** Samma mål som vänernas steg-streak (utils/streak.ts). */
export const STEP_GOAL = STREAK_STEP_GOAL;
/** Högsta personliga mål, och gränsen där siffran i ringen behöver mindre text. */
export const BONUS_STEP_GOAL = 10000;
/**
 * Användarens personliga stegmål från onboardingen (1.4), för ringen på hemskärmen.
 * Konton utan svar har STEP_GOAL. Ringen, statusraden, veckobockarna och belöningarna räknar
 * mot det här målet; vänstreaken räknar alltid STEP_GOAL så att vänner jämförs lika.
 */
export const personalStepGoal = (user?: { stepGoal?: unknown } | null): number => {
  const goal = Number(user?.stepGoal);
  return Number.isFinite(goal) && goal >= 1000 && goal <= BONUS_STEP_GOAL ? goal : STEP_GOAL;
};
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export type DayDoc = {
  dateKey?: string;
  points?: { total?: number; used?: number };
  progress?: { steps?: number };
};

export const eatWin = (day?: DayDoc | null) => {
  const used = day?.points?.used ?? 0;
  const total = day?.points?.total ?? 0;
  return used > 0 && used <= total;
};

/** Klarade dagen sitt stegmål? Utan mål räknas STEP_GOAL (som vänstreaken). */
export const moveWin = (day?: DayDoc | null, goal: number = STEP_GOAL) =>
  (day?.progress?.steps ?? 0) >= goal;

/** 0 = inte nått målet, 1 = målet, 2 = dubbla målet, 3 = trippla målet. */
export type StepLevel = 0 | 1 | 2 | 3;
export const stepLevel = (steps: number, goal: number): StepLevel => {
  if (!(goal > 0) || steps < goal) return 0;
  if (steps >= goal * 3) return 3;
  if (steps >= goal * 2) return 2;
  return 1;
};

export const formatNumber = (n: number) =>
  Math.round(n).toLocaleString("en-US");

export const ptsWord = (n: number) => (Math.abs(n) === 1 ? "pt" : "pts");

export type MealSlot = "Breakfast" | "Lunch" | "Dinner" | "Snack";

export const slotForNow = (date = new Date()): MealSlot => {
  const h = date.getHours();
  if (h >= 5 && h < 11) return "Breakfast";
  if (h >= 11 && h < 15) return "Lunch";
  if (h >= 17 && h < 22) return "Dinner";
  return "Snack";
};

/** Raden under stegringen, räknad mot användarens eget mål. */
export const stepsStatusFor = (steps: number, goal: number = STEP_GOAL) => {
  const level = stepLevel(steps, goal);
  if (level === 3) return "Triple goal";
  if (level === 2) return "Double goal";
  if (level === 1) return "Goal reached · bonus lap on";
  const rem = goal - steps;
  if (rem <= 1000) return "Almost there";
  if (steps >= goal / 2) return "Over halfway";
  if (steps > 0) return "Good start";
  return "Not started yet";
};

const startOfLocalDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate());

/** Matches `getDateKey()` (local date) for a local calendar day. */
const dateKeyForLocalDay = (d: Date) => formatLocalYmd(d);

export type JourneyPosition = {
  /** 1–7 within the current block */
  dayInWeek: number;
  /** 1-based */
  weekNumber: number;
  blockStart: Date;
};

export const getJourneyPosition = (createdAt: unknown): JourneyPosition => {
  const start = startOfLocalDay(parseUserCreatedAt(createdAt));
  const today = startOfLocalDay(new Date());
  const dayIndex = Math.max(0, Math.round((today.getTime() - start.getTime()) / DAY_MS));
  const weekIndex = Math.floor(dayIndex / 7);
  const blockStart = new Date(start);
  blockStart.setDate(start.getDate() + weekIndex * 7);
  return {
    dayInWeek: (dayIndex % 7) + 1,
    weekNumber: weekIndex + 1,
    blockStart,
  };
};

export type WeekDay = {
  n: number;
  label: string;
  dateKey: string;
  isToday: boolean;
  isFuture: boolean;
  isCheckIn: boolean;
  eat: boolean;
  move: boolean;
  both: boolean;
  hasData: boolean;
};

export const buildWeek = (
  createdAt: unknown,
  days: DayDoc[],
  today?: DayDoc | null,
  stepGoal: number = STEP_GOAL,
): WeekDay[] => {
  const { dayInWeek, blockStart } = getJourneyPosition(createdAt);
  const todayKey = getDateKey();
  const byKey: Record<string, DayDoc> = {};
  for (const d of days) {
    if (d?.dateKey) byKey[d.dateKey] = d;
  }
  if (today) byKey[todayKey] = today;

  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(blockStart);
    date.setDate(blockStart.getDate() + i);
    const n = i + 1;
    const isToday = n === dayInWeek;
    const dateKey = isToday ? todayKey : dateKeyForLocalDay(date);
    const doc = byKey[dateKey];
    const eat = eatWin(doc);
    const move = moveWin(doc, stepGoal);
    return {
      n,
      label: n === 7 ? "Check" : WEEKDAYS[date.getDay()],
      dateKey,
      isToday,
      isFuture: n > dayInWeek,
      isCheckIn: n === 7,
      eat,
      move,
      both: eat && move,
      hasData: !!doc && n < dayInWeek,
    };
  });
};
