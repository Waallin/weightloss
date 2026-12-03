import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const KCAL_PRIMARY_KEY = "kcal_primary";

interface DisplayState {
  /** Visa kcal som huvudvärde och poäng i liten text. Av som standard: poäng är kärnan. */
  kcalPrimary: boolean;
  hydrateDisplay: () => Promise<void>;
  setKcalPrimary: (enabled: boolean) => void;
}

const useDisplayStore = create<DisplayState>((set) => ({
  kcalPrimary: false,
  hydrateDisplay: async () => {
    const stored = await AsyncStorage.getItem(KCAL_PRIMARY_KEY);
    if (stored === "true") set({ kcalPrimary: true });
  },
  setKcalPrimary: (kcalPrimary) => {
    set({ kcalPrimary });
    AsyncStorage.setItem(KCAL_PRIMARY_KEY, kcalPrimary ? "true" : "false");
  },
}));

export default useDisplayStore;
