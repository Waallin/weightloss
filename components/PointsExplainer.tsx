import React, { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MotiView } from "moti";
import { ReduceMotion } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { colors } from "../constants/colors";
import { typography } from "../constants/texts";
import { analyticsEvents } from "../constants/analytics";
import { trackMixpanelEvent } from "../services/mixpanel";
import useDisplayStore from "../stores/useDisplayStore";

export const POINTS_EXPLAINER_SEEN_KEY = "points_explainer_seen";

// Delas mellan skärmarna så att två resultatkort i samma körning inte båda visar den
let seenThisSession = false;

interface PointsExplainerProps {
  points: number;
  /** Skäl för just den här maten (getFoodPointsReason). null = bara den allmänna texten. */
  reason?: string | null;
  source: "photo" | "text" | "barcode";
}

/**
 * Engångsförklaring på första resultatkortet i poängläge: varför maten kostar X poäng.
 * Sparas som visad i AsyncStorage när den visas, så den kommer bara en gång.
 * Visas aldrig i kcal-läge.
 */
const PointsExplainer: React.FC<PointsExplainerProps> = ({ points, reason, source }) => {
  const displayMode = useDisplayStore((s) => s.displayMode);
  const [visible, setVisible] = useState(false);
  const decidedRef = useRef(false);

  useEffect(() => {
    if (displayMode !== "points" || decidedRef.current || seenThisSession) return;
    decidedRef.current = true;
    let cancelled = false;
    AsyncStorage.getItem(POINTS_EXPLAINER_SEEN_KEY)
      .then((seen) => {
        if (cancelled || seen || seenThisSession) return;
        seenThisSession = true;
        setVisible(true);
        AsyncStorage.setItem(POINTS_EXPLAINER_SEEN_KEY, "1").catch(() => {});
        trackMixpanelEvent(analyticsEvents.pointsExplainerShown, {
          source,
          points,
          has_reason: !!reason,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [displayMode]);

  if (!visible || displayMode !== "points") return null;

  const dismiss = () => {
    Haptics.selectionAsync();
    setVisible(false);
    trackMixpanelEvent(analyticsEvents.pointsExplainerDismissed, { source, points });
  };

  return (
    <MotiView
      from={{ opacity: 0, translateY: 6 }}
      animate={{ opacity: 1, translateY: 0 }}
      transition={{ type: "timing", duration: 320, delay: 350, reduceMotion: ReduceMotion.Never }}
      accessibilityRole="summary"
      style={{
        marginTop: 18,
        padding: 14,
        borderRadius: 14,
        backgroundColor: "#F2F2F4",
        gap: 6,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Ionicons name="help-circle" size={18} color={colors.goals.eat} />
        <Text style={{ ...typography.bodySemiBold, fontSize: 15, color: colors.text.primary }}>
          Why {points} {points === 1 ? "point" : "points"}?
        </Text>
      </View>
      <Text style={{ ...typography.body, fontSize: 14, lineHeight: 20, color: colors.goals.muted }}>
        Points are calories, adjusted for how full a food keeps you. Protein and fiber keep you full, so
        they cost less. Sugar and fat cost more.
      </Text>
      {reason ? (
        <Text style={{ ...typography.bodySemiBold, fontSize: 14, lineHeight: 20, color: colors.text.primary }}>
          {reason}
        </Text>
      ) : null}
      <Pressable
        onPress={dismiss}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel="Got it"
        style={({ pressed }) => ({
          alignSelf: "flex-end",
          marginTop: 4,
          height: 36,
          paddingHorizontal: 16,
          borderRadius: 10,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: colors.text.primary,
          opacity: pressed ? 0.8 : 1,
        })}
      >
        <Text style={{ ...typography.bodySemiBold, fontSize: 14, color: colors.ui.white }}>Got it</Text>
      </Pressable>
    </MotiView>
  );
};

export default PointsExplainer;
