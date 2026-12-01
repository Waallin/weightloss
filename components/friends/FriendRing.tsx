import React from "react";
import { Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import GoalRing from "../GoalRing";
import { colors } from "../../constants/colors";
import { typography } from "../../constants/texts";
import { initialOf } from "../../utils/friendCode";
import { STREAK_STEP_GOAL } from "../../utils/streak";

/**
 * Initial i en stegring (samma lila som "Move daily"). Ringen fylls mot 5 000 steg,
 * och en bock visas när målet är nått.
 */
const FriendRing = ({
  name,
  color,
  steps,
  done,
  connected = true,
  size = 64,
  ringWidth = 5,
}: {
  name?: string | null;
  color?: string;
  steps: number;
  done: boolean;
  connected?: boolean;
  size?: number;
  ringWidth?: number;
}) => {
  const inner = size - ringWidth * 2 - 6;
  const badge = Math.round(size * 0.32);
  const fill = connected ? Math.min(steps / STREAK_STEP_GOAL, 1) * 100 : 0;
  return (
    <View style={{ width: size, height: size }}>
      <GoalRing
        fill={fill}
        color={colors.goals.moveRing}
        size={size}
        width={ringWidth}
        trackColor={connected ? colors.goals.ringTrack : "#F2F2F4"}
      >
        <View
          style={{
            width: inner,
            height: inner,
            borderRadius: inner / 2,
            backgroundColor: color ?? colors.goals.dark,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            style={{
              ...typography.bodySemiBold,
              fontSize: Math.round(inner * 0.42),
              lineHeight: Math.round(inner * 0.56),
              color: colors.ui.white,
            }}
          >
            {initialOf(name)}
          </Text>
        </View>
      </GoalRing>
      {done ? (
        <View
          style={{
            position: "absolute",
            right: -2,
            bottom: -2,
            width: badge,
            height: badge,
            borderRadius: badge / 2,
            backgroundColor: colors.goals.move,
            borderWidth: 2.5,
            borderColor: colors.ui.white,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name="checkmark" size={Math.round(badge * 0.6)} color={colors.ui.white} />
        </View>
      ) : null}
    </View>
  );
};

export const FLAME = "#FF7A1A";
export const FLAME_SOFT = "#FFF1E6";

/** 🔥-ersättning: flamikon och antal dagar. Visas bara när streaken är minst 1. */
export const StreakChip = ({ days, size = "sm" }: { days: number; size?: "sm" | "md" }) => {
  if (days <= 0) return null;
  const md = size === "md";
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 3,
        backgroundColor: FLAME_SOFT,
        borderRadius: 999,
        paddingHorizontal: md ? 10 : 7,
        paddingVertical: md ? 4 : 2,
      }}
    >
      <Ionicons name="flame" size={md ? 15 : 12} color={FLAME} />
      <Text style={{ ...typography.captionSemiBold, fontSize: md ? 14 : 12, color: "#C2510A" }}>{days}</Text>
    </View>
  );
};

export default FriendRing;
