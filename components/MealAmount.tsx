import React from "react";
import { Text, View } from "react-native";
import { colors } from "../constants/colors";
import { kcalLabels, typography } from "../constants/texts";
import useDisplayStore from "../stores/useDisplayStore";
import { validKcal } from "../utils/kcal";

interface MealAmountProps {
  points: number | string;
  /** Kcal för portionen. Saknas den i läge "kcal" visas "– kcal" (aldrig poäng). */
  calories?: number | null;
  /** Text efter värdet på den lilla raden, t.ex. "this meal" eller "120 g" */
  caption?: string;
}

/**
 * Stort värde med liten rad under, enligt visningsläget i Preferences:
 * - both: "7 points" stort, "≈ 640 kcal · this meal" litet
 * - points: "7 points" stort, "this meal" litet
 * - kcal: "640 kcal" stort, "this meal" litet
 */
const MealAmount: React.FC<MealAmountProps> = ({ points, calories, caption }) => {
  const mode = useDisplayStore((s) => s.displayMode);
  const kcal = validKcal(calories);
  const pointsNum = Number(points);
  const showKcalBig = mode === "kcal";

  const bigValue = showKcalBig ? (kcal ?? "–") : points;
  const bigUnit = showKcalBig ? kcalLabels.unit : pointsNum === 1 ? "point" : "points";
  const small = mode === "both" && kcal !== null ? kcalLabels.approx(kcal) : null;
  const smallLine = [small, caption].filter(Boolean).join(" · ");

  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
        <Text style={{ ...typography.displayNumeric, fontSize: 56, lineHeight: 62, color: colors.goals.eat }}>
          {bigValue}
        </Text>
        <Text style={{ ...typography.cardTitle, fontSize: 17, color: colors.goals.eat }}>{bigUnit}</Text>
      </View>
      {smallLine ? (
        <Text style={{ ...typography.body, fontSize: 15, color: colors.goals.muted }}>{smallLine}</Text>
      ) : null}
    </View>
  );
};

export default MealAmount;
