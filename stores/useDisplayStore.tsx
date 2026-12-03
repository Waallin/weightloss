import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const FOOD_DISPLAY_KEY = "food_display_mode";

/**
 * Hur mat och dagsbudget visas:
 * - "both" (standard): poäng stort, kcal i liten text
 * - "points": bara poäng
 * - "kcal": bara kcal (budgeten visas i kcal)
 */
export type FoodDisplayMode = "both" | "points" | "kcal";
export const FOOD_DISPLAY_MODES: readonly FoodDisplayMode[] = ["points", "both", "kcal"];

const isMode = (v: unknown): v is FoodDisplayMode => v === "both" || v === "points" || v === "kcal";

interface DisplayState {
  displayMode: FoodDisplayMode;
  hydrateDisplay: () => Promise<void>;
  setDisplayMode: (mode: FoodDisplayMode) => void;
}

const useDisplayStore = create<DisplayState>((set) => ({
  displayMode: "both",
  hydrateDisplay: async () => {
    const stored = await AsyncStorage.getItem(FOOD_DISPLAY_KEY);
    if (isMode(stored)) set({ displayMode: stored });
  },
  setDisplayMode: (displayMode) => {
    set({ displayMode });
    AsyncStorage.setItem(FOOD_DISPLAY_KEY, displayMode);
  },
}));

export default useDisplayStore;
