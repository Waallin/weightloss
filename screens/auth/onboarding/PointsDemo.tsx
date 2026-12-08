import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { MotiView } from "moti";
import { ReduceMotion } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../../../constants/colors";
import { typography } from "../../../constants/texts";
import { formatNumber } from "../../../utils/goals";
import { onboardingCard } from "./onboardingUI";

/**
 * Poängen på en bild: dagsbudgeten, en måltid dras av, en promenad lägger tillbaka.
 * Går i en slinga: full budget → måltid → steg → paus → om.
 */
const PointsDemo: React.FC<{ budget: number; mealPoints: number; steps: number; stepPoints: number }> = ({
  budget,
  mealPoints,
  steps,
  stepPoints,
}) => {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const durations = [1300, 1700, 2600];
    const t = setTimeout(() => setPhase((p) => (p + 1) % 3), durations[phase]);
    return () => clearTimeout(t);
  }, [phase]);

  const left = budget - (phase >= 1 ? mealPoints : 0) + (phase >= 2 ? stepPoints : 0);
  const fill = Math.min(100, (left / Math.max(budget, 1)) * 100);
  const timing = { type: "timing" as const, duration: 500, reduceMotion: ReduceMotion.Never };

  return (
    <View style={{ ...onboardingCard, gap: 14 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
        <Text style={{ ...typography.cardTitle, color: colors.text.primary }}>Today’s points</Text>
        <Text style={{ ...typography.bodyMedium, color: colors.goals.muted }}>budget {budget}</Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
        <MotiView
          key={left}
          from={{ scale: 1.12, opacity: 0.6 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "timing", duration: 300, reduceMotion: ReduceMotion.Never }}
        >
          <Text style={{ ...typography.displayNumeric, fontSize: 40, lineHeight: 46, color: colors.text.primary }}>{left}</Text>
        </MotiView>
        <Text style={{ ...typography.bodyMedium, color: colors.goals.muted }}>left</Text>
      </View>
      <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.goals.ringTrack, overflow: "hidden" }}>
        <MotiView
          animate={{ width: `${fill}%` }}
          transition={timing}
          style={{ height: "100%", borderRadius: 5, backgroundColor: colors.goals.eatRing }}
        />
      </View>
      <View style={{ gap: 8 }}>
        <Row
          visible={phase >= 1}
          icon="restaurant"
          color={colors.goals.eatRing}
          soft={colors.goals.eatSoft}
          label="Chicken salad"
          value={`−${mealPoints}`}
          valueColor={colors.text.primary}
        />
        <Row
          visible={phase >= 2}
          icon="footsteps"
          color={colors.goals.moveRing}
          soft={colors.goals.moveSoft}
          label={`${formatNumber(steps)} steps`}
          value={`+${stepPoints}`}
          valueColor={colors.goals.move}
        />
      </View>
    </View>
  );
};

const Row: React.FC<{
  visible: boolean;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  color: string;
  soft: string;
  label: string;
  value: string;
  valueColor: string;
}> = ({ visible, icon, color, soft, label, value, valueColor }) => (
  <MotiView
    animate={{ opacity: visible ? 1 : 0, translateX: visible ? 0 : -12 }}
    transition={{ type: "timing", duration: 350, reduceMotion: ReduceMotion.Never }}
    style={{ flexDirection: "row", alignItems: "center", gap: 12, height: 40 }}
  >
    <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: soft, alignItems: "center", justifyContent: "center" }}>
      <Ionicons name={icon} size={18} color={color} />
    </View>
    <Text style={{ ...typography.cardTitle, color: colors.text.primary, flex: 1 }}>{label}</Text>
    <Text style={{ ...typography.displayNumeric, fontSize: 20, lineHeight: 24, color: valueColor }}>{value}</Text>
  </MotiView>
);

export default PointsDemo;
