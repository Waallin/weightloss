// Dagsbudgeten i poäng räknas som målkalorier / 100 (se services/dietPoints.tsx),
// så budgeten i kcal blir poäng × 100.
export const KCAL_PER_BUDGET_POINT = 100;

export const validKcal = (calories?: number | string | null): number | null => {
  if (calories === null || calories === undefined) return null;
  const n = Number(calories);
  // 0 kcal (kaffe, grönsaker) är ett riktigt värde, inte "saknas"
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};

/** Summa kcal för loggad mat. Rader utan kcal (t.ex. äldre skanningar) räknas inte med. */
export const sumKcal = (entries: { calories?: number | string | null }[] | null | undefined): number =>
  (entries ?? []).reduce((sum, entry) => sum + (validKcal(entry?.calories) ?? 0), 0);

export const kcalBudget = (totalPoints: number): number => Math.round(totalPoints * KCAL_PER_BUDGET_POINT);
