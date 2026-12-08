import React, { useEffect, useState } from "react";
import { ActivityIndicator, AppState, Text, View } from "react-native";
import { MotiView } from "moti";
import { ReduceMotion } from "react-native-reanimated";
import { MaterialIcons } from "@expo/vector-icons";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import { ONBOARDING_CARD_RADIUS } from "./onboardingUI";
import { textStyles, typography } from "../../../constants/texts";

const ITEMS = [
  "Calculating your daily points",
  "Setting your step goal",
  "Estimating your goal date",
];
/** Tid per rad. Hela listan tar ITEMS.length * STEP_MS. */
export const PLAN_CHECKLIST_STEP_MS = 1100;

/** "Building your plan": rad för rad bockas av. onDone körs när sista raden är klar. */
const PlanChecklist: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [done, setDone] = useState(0);
  // Apples recensionsruta gör appen "inactive": stå still tills den är stängd.
  const [active, setActive] = useState(AppState.currentState === "active");

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => setActive(state === "active"));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!active) return;
    if (done >= ITEMS.length) {
      onDone();
      return;
    }
    const timer = setTimeout(() => setDone((d) => d + 1), PLAN_CHECKLIST_STEP_MS);
    return () => clearTimeout(timer);
  }, [done, active]);

  return (
    <View style={{ flex: 1, justifyContent: "center", gap: spacing.lg }}>
      <Text style={{ ...textStyles.onboardingTitle, textAlign: "center" }}>Building your plan</Text>
      <View
        style={{
          backgroundColor: colors.ui.white,
          borderRadius: ONBOARDING_CARD_RADIUS,
          padding: spacing.lg,
          gap: spacing.md,
          borderWidth: 1,
          borderColor: colors.ui.cardBorder,
        }}
      >
        {ITEMS.map((item, index) => {
          const isDone = index < done;
          const active = index === done;
          return (
            <MotiView
              key={item}
              from={{ opacity: 0, translateY: 8 }}
              animate={{ opacity: index <= done ? 1 : 0.35, translateY: 0 }}
              transition={{ type: "timing", duration: 350, reduceMotion: ReduceMotion.Never }}
              style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
            >
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: isDone ? colors.goals.eat : colors.goals.eatSoft,
                }}
              >
                {isDone ? (
                  <MaterialIcons name="check" size={18} color={colors.ui.white} />
                ) : active ? (
                  <ActivityIndicator size="small" color={colors.goals.eat} />
                ) : null}
              </View>
              <Text style={{ ...typography.bodySemiBold, fontSize: 17, color: colors.text.primary, flex: 1 }}>
                {item}
              </Text>
            </MotiView>
          );
        })}
      </View>
    </View>
  );
};

export default PlanChecklist;
