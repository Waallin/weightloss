const calculateStepCalories = (steps: number) => {
    return Math.round(steps * 0.04);
};

const calculateBaseMaintenanceCalories = (
    weight: number,
    height: number,
    age: number,
    gender: string
) => {
    const male = 88.362 + 13.397 * weight + 4.799 * height - 5.677 * age;
    const female = 447.593 + 9.247 * weight + 3.098 * height - 4.33 * age;
    // "Prefer not to say" (gender "Other") får snittet av de två formlerna
    const bmr = gender === "Male" ? male : gender === "Female" ? female : (male + female) / 2;
    return Math.round(bmr * 1.35);
};

export const calculatePoints = (
    weight: number,
    height: number,
    age: number,
    gender: string,
    steps: number,
    requestedDeficit = 800,
) => {
    // Under 18 räknas budgeten på underhåll, utan kaloriunderskott
    const deficit = age < 18 ? 0 : requestedDeficit;
    const baseMaintenance = calculateBaseMaintenanceCalories(
        weight,
        height,
        age,
        gender
    );
    const stepBonusCalories = calculateStepCalories(steps);

    const maintenanceCalories = baseMaintenance + stepBonusCalories;
    const targetCalories = maintenanceCalories - deficit;

    const base = Math.round((baseMaintenance - deficit) / 100);
    const stepBonus = Math.round(stepBonusCalories / 100);
    const total = base + stepBonus;

    return {
        base,
        stepBonus,
        total
    };
};

const PROTEIN_PER_100_KCAL_REF = 8;
const FIBER_PER_100_KCAL_REF = 2;
const GRAMS_PER_100_KCAL_REF = 80;

export type FoodPointInput = {
    calories: number;
    protein: number;
    fiber: number;
    estimatedGrams: number;
};

export const calculateFoodPoints = (food: FoodPointInput): number => {
    const calories = food.calories ?? 0;
    if (calories <= 0) return 0;

    const protein = food.protein ?? 0;
    const fiber = food.fiber ?? 0;
    const estimatedGrams = food.estimatedGrams ?? 0;

    const per100 = calories / 100;
    const proteinScore = Math.min((protein / per100) / PROTEIN_PER_100_KCAL_REF, 1);
    const fiberScore = Math.min((fiber / per100) / FIBER_PER_100_KCAL_REF, 1);
    const volumeScore =
        estimatedGrams > 0
            ? Math.min((estimatedGrams / per100) / GRAMS_PER_100_KCAL_REF, 1)
            : 0;

    const satiety = proteinScore * 0.5 + fiberScore * 0.2 + volumeScore * 0.3;
    const costMultiplier = 1.3 - satiety * 0.6;

    return Math.max(0, Math.round(per100 * costMultiplier));
};
/**
 * Kort förklaring till varför just den här maten kostar som den gör, utifrån samma
 * mättnadsmått som calculateFoodPoints. null = inget tydligt skäl, då visas bara den
 * allmänna texten.
 */
export const getFoodPointsReason = (food: FoodPointInput): string | null => {
    const calories = food.calories ?? 0;
    if (calories <= 0) return null;

    const per100 = calories / 100;
    const protein = Math.min(((food.protein ?? 0) / per100) / PROTEIN_PER_100_KCAL_REF, 1) * 0.5;
    const fiber = Math.min(((food.fiber ?? 0) / per100) / FIBER_PER_100_KCAL_REF, 1) * 0.2;
    const grams = food.estimatedGrams ?? 0;
    const volume = grams > 0 ? Math.min((grams / per100) / GRAMS_PER_100_KCAL_REF, 1) * 0.3 : 0;
    const costMultiplier = 1.3 - (protein + fiber + volume) * 0.6;

    if (costMultiplier >= 1.15) {
        return "This one is low in protein and fiber, so it costs a bit more.";
    }
    if (costMultiplier <= 1) {
        // Det som drog ner priset mest
        if (protein >= fiber && protein >= volume) {
            return "This one is packed with protein, so it costs less than its calories.";
        }
        if (fiber >= volume) {
            return "This one has plenty of fiber, so it costs less than its calories.";
        }
        return "This one is a big, filling portion for its calories, so it costs less.";
    }
    return null;
};
