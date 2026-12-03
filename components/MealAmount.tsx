import React from "react";
import { Text, View } from "react-native";
import { colors } from "../constants/colors";
import { kcalLabels, typography } from "../constants/texts";
import useDisplayStore from "../stores/useDisplayStore";

interface MealAmountProps {
  points: number | string;
  /** Kcal för portionen. Saknas den visas bara poäng. */
  calories?: number | null;
  /** Text efter värdet på den lilla raden, t.ex. "this meal" eller "120 g" */
  caption?: string;
}

export const validKcal = (calories?: number | null) => {
  const n = Number(calories);
  return calories !== null && calories !== undefined && Number.isFinite(n) && n > 0
    ? Math.round(n)
    : null;
};

/**
 * Stort värde med liten rad under. Poäng är huvudvärde och kcal står litet ("≈ 420 kcal").
 * Med "Show calories first" påslaget byter de plats.
 */
const MealAmount: React.FC<MealAmountProps> = ({ points, calories, caption }) => {
  const kcalPrimary = useDisplayStore((s) => s.kcalPrimary);
  const kcal = validKcal(calories);
  const pointsNum = Number(points);
  const pointsFinite = Number.isFinite(pointsNum);
  const showKcalBig = kcalPrimary && kcal !== null;

  const bigValue = showKcalBig ? kcal : points;
  const bigUnit = showKcalBig ? kcalLabels.unit : pointsNum === 1 ? "point" : "points";
  const small = showKcalBig
    ? pointsFinite
      ? kcalLabels.points(pointsNum)
      : null
    : kcal !== null
      ? kcalLabels.approx(kcal)
      : null;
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
