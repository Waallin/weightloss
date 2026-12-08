// Rena beräkningar för onboardingens plan (1.4). Inga RN-beroenden, så att de kan testas med node --test.

/** Lugnt tempo som grafen och måldatumet bygger på. Det är en uppskattning, inget löfte. */
export const STEADY_KG_PER_WEEK = 0.5;
/** Målvikt som ger lägre BMI än så här stoppas ("Let's pick a healthier goal"). */
export const MIN_HEALTHY_BMI = 18.5;

const DAY_MS = 24 * 60 * 60 * 1000;

export const MAIN_GOALS = [
  { id: "lose_weight", label: "Lose weight" },
  { id: "eat_healthier", label: "Eat healthier" },
  { id: "get_active", label: "Get more active" },
  { id: "feel_better", label: "Feel better in my body" },
] as const;
export type MainGoalId = (typeof MAIN_GOALS)[number]["id"];

export const TARGET_EVENTS = [
  { id: "christmas", label: "Christmas" },
  { id: "new_year", label: "New Year" },
  { id: "holiday", label: "A holiday" },
  { id: "event", label: "A wedding or event" },
  { id: "none", label: "No date in mind" },
] as const;
export type TargetEventId = (typeof TARGET_EVENTS)[number]["id"];

export const OBSTACLES = [
  {
    id: "counting",
    label: "Counting calories is tedious",
    mirror: "Counting is exactly what Kudoo removes. Snap a photo, get your points, done.",
  },
  {
    id: "motivation",
    label: "I lose motivation",
    mirror: "Two small goals a day and a streak to keep. Easy to come back to, one day at a time.",
  },
  {
    id: "time",
    label: "I don't have time",
    mirror: "Logging a meal takes a few seconds, and your steps count by themselves.",
  },
  {
    id: "cravings",
    label: "Cravings",
    mirror: "Nothing is off limits. Foods with more protein and fibre cost fewer points, so filling choices go further.",
  },
  {
    id: "what_to_eat",
    label: "I don't know what to eat",
    mirror: "Every food shows its points, so you can see what fits your day before you eat it.",
  },
] as const;
export type ObstacleId = (typeof OBSTACLES)[number]["id"];

export const STEP_BANDS = [
  { id: "under_3k", label: "Under 3,000", goal: 4000 },
  { id: "3k_6k", label: "3,000 – 6,000", goal: 6000 },
  { id: "6k_10k", label: "6,000 – 10,000", goal: 8000 },
  { id: "10k_plus", label: "10,000+", goal: 10000 },
] as const;
export type StepBandId = (typeof STEP_BANDS)[number]["id"];

/** Personligt stegmål nära där användaren är i dag. Högst 10 000 (bonusvarven på hemskärmen börjar där). */
export function stepGoalForBand(band: StepBandId | null | undefined): number {
  return STEP_BANDS.find((b) => b.id === band)?.goal ?? 6000;
}

export function bmi(weightKg: number, heightCm: number): number {
  if (!(heightCm > 0)) return 0;
  const m = heightCm / 100;
  return weightKg / (m * m);
}

/** Lägsta målvikt (hela kg, avrundat uppåt) som ger BMI ≥ 18,5. */
export function minHealthyWeightKg(heightCm: number): number {
  const m = heightCm / 100;
  return Math.ceil(MIN_HEALTHY_BMI * m * m);
}

export function isHealthyGoal(goalKg: number, heightCm: number): boolean {
  return bmi(goalKg, heightCm) >= MIN_HEALTHY_BMI;
}

/** Veckor till målet i lugnt tempo. 0 om målet inte är lägre än dagens vikt. */
export function weeksToGoal(startKg: number, goalKg: number): number {
  const delta = startKg - goalKg;
  if (!(delta > 0)) return 0;
  return Math.ceil(delta / STEADY_KG_PER_WEEK);
}

/** Uppskattat datum då målvikten nås, eller null om det inte finns något att gå ner. */
export function estimateGoalDate(startKg: number, goalKg: number, today = new Date()): Date | null {
  const weeks = weeksToGoal(startKg, goalKg);
  if (weeks === 0) return null;
  const d = startOfDay(today);
  d.setDate(d.getDate() + weeks * 7); // setDate, inte millisekunder: tål sommartid
  return d;
}

/** Uppskattad vikt ett visst datum, i samma lugna tempo, aldrig under målet. */
export function projectedWeightAt(startKg: number, goalKg: number, date: Date, today = new Date()): number {
  const days = Math.max(0, (startOfDay(date).getTime() - startOfDay(today).getTime()) / DAY_MS);
  const lost = (days / 7) * STEADY_KG_PER_WEEK;
  return Math.max(goalKg, startKg - lost);
}

/**
 * Datum för de fasta händelserna. Jul och nyår är nästa 25/12 och 1/1 som inte har passerat.
 * Semester och event har inget eget datum; där väljer användaren månad (monthOffset 1–12).
 */
export function targetEventDate(
  event: TargetEventId | null | undefined,
  monthOffset: number | null | undefined,
  today = new Date(),
): Date | null {
  const t = startOfDay(today);
  if (event === "christmas") {
    const d = new Date(t.getFullYear(), 11, 25);
    return d.getTime() >= t.getTime() ? d : new Date(t.getFullYear() + 1, 11, 25);
  }
  if (event === "new_year") return new Date(t.getFullYear() + 1, 0, 1);
  if ((event === "holiday" || event === "event") && monthOffset && monthOffset > 0) {
    // Mitten av vald månad
    return new Date(t.getFullYear(), t.getMonth() + monthOffset, 15);
  }
  return null;
}

/** Nästa 12 månader som val för semester/event: offset 1 = nästa månad. */
export function upcomingMonths(today = new Date(), count = 12): { offset: number; label: string }[] {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const list: { offset: number; label: string }[] = [];
  for (let offset = 1; offset <= count; offset += 1) {
    const d = new Date(today.getFullYear(), today.getMonth() + offset, 1);
    list.push({ offset, label: `${months[d.getMonth()]} ${d.getFullYear()}` });
  }
  return list;
}

export function formatShortDate(date: Date): string {
  const months = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  return `${date.getDate()} ${months[date.getMonth()]}`;
}

/** Medelpunkt i åldersgruppen, som födelseår (för poängberäkningen). */
export function birthYearForAgeGroup(group: string, currentYear = new Date().getFullYear()): number {
  switch (group) {
    case "under-18":
      return currentYear - 16;
    case "18-29":
      return currentYear - 24;
    case "30-44":
      return currentYear - 37;
    case "45-59":
      return currentYear - 52;
    case "60+":
      return currentYear - 67;
    default:
      return currentYear - 35;
  }
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
