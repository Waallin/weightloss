import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const FOOD_DISPLAY_KEY = "food_display_mode";

/**
 * Hur mat och dagsbudget visas. Man väljer det ena eller det andra, aldrig båda:
 * - "points" (standard): bara poäng
 * - "kcal": bara kcal (budgeten visas i kcal)
 */
export type FoodDisplayMode = "points" | "kcal";
export const FOOD_DISPLAY_MODES: readonly FoodDisplayMode[] = ["points", "kcal"];

const isMode = (v: unknown): v is FoodDisplayMode => v === "points" || v === "kcal";

interface DisplayState {
  displayMode: FoodDisplayMode;
  hydrateDisplay: () => Promise<void>;
  setDisplayMode: (mode: FoodDisplayMode) => void;
}

const useDisplayStore = create<DisplayState>((set) => ({
  displayMode: "points",
  hydrateDisplay: async () => {
    const stored = await AsyncStorage.getItem(FOOD_DISPLAY_KEY);
    if (isMode(stored)) {
      set({ displayMode: stored });
    } else if (stored !== null) {
      // Gamla läget "both" (1.3.5 build 94 och tidigare) blir "points"
      set({ displayMode: "points" });
      AsyncStorage.setItem(FOOD_DISPLAY_KEY, "points");
    }
  },
  setDisplayMode: (displayMode) => {
    set({ displayMode });
    AsyncStorage.setItem(FOOD_DISPLAY_KEY, displayMode);
  },
}));

export default useDisplayStore;
