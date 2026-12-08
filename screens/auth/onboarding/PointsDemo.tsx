import React, { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { MotiView } from "moti";
import Animated, { Easing, ReduceMotion, useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient as SvgGradient, Stop } from "react-native-svg";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import * as haptics from "expo-haptics";
import { colors } from "../../../constants/colors";
import { typography } from "../../../constants/texts";
import { formatNumber } from "../../../utils/goals";
import { onboardingCard } from "./onboardingUI";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const RING = 172;
const STROKE = 14;
const R = (RING - STROKE) / 2;
const CIRC = 2 * Math.PI * R;
/** Full budget → måltid dras av → steg läggs till → paus → om */
const PHASE_MS = [1500, 1900, 2800];

/** Räknar mjukt mellan två heltal */
const useTween = (target: number, duration = 520) => {
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);
  useEffect(() => {
    const from = fromRef.current;
    if (from === target) return;
    let raf = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / duration);
      const v = Math.round(from + (target - from) * (1 - Math.pow(1 - t, 3)));
      setValue(v);
      fromRef.current = v;
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
};

/**
 * Poängen på en bild: en ring med dagens budget. En måltid drar av, en promenad lägger tillbaka.
 * Ändringen flyter upp ur ringen med en lätt haptik (bara första varvet).
 */
const PointsDemo: React.FC<{ budget: number; mealPoints: number; steps: number; stepPoints: number }> = ({
  budget,
  mealPoints,
  steps,
  stepPoints,
}) => {
  const [phase, setPhase] = useState(0);
  const [loop, setLoop] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      if (phase === 2) setLoop((l) => l + 1);
      setPhase((p) => (p + 1) % 3);
    }, PHASE_MS[phase]);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase === 0 || loop > 0) return;
    haptics.impactAsync(phase === 1 ? haptics.ImpactFeedbackStyle.Light : haptics.ImpactFeedbackStyle.Medium);
  }, [phase, loop]);

  const safeBudget = Math.max(budget, 1);
  const left = budget - (phase >= 1 ? mealPoints : 0) + (phase >= 2 ? stepPoints : 0);
  const shown = useTween(left);

  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(Math.min(1, left / safeBudget), {
      duration: 700,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.Never,
    });
  }, [left, safeBudget]);
  const arcProps = useAnimatedProps(() => ({ strokeDashoffset: CIRC * (1 - progress.value) }));

  const delta =
    phase === 1
      ? { text: `−${mealPoints}`, color: colors.goals.eatSoftText, bg: colors.goals.eatSoft }
      : phase === 2
        ? { text: `+${stepPoints}`, color: colors.goals.move, bg: colors.goals.moveSoft }
        : null;

  return (
    <View style={{ ...onboardingCard, padding: 18, gap: 16 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Text style={{ ...typography.cardTitle, color: colors.text.primary }}>Today</Text>
        <View style={{ backgroundColor: colors.goals.eatSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
          <Text style={{ ...typography.bodyMedium, fontSize: 13, lineHeight: 17, color: colors.goals.eatSoftText }}>
            Budget {budget}
          </Text>
        </View>
      </View>

      <View style={{ alignSelf: "center", width: RING, height: RING, alignItems: "center", justifyContent: "center" }}>
        <View
          style={{
            position: "absolute",
            width: RING - 28,
            height: RING - 28,
            borderRadius: RING,
            backgroundColor: colors.goals.eatSoft,
            opacity: 0.55,
          }}
        />
        <Svg width={RING} height={RING} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
          <Defs>
            <SvgGradient id="pointsArc" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#0B8F5E" />
              <Stop offset="0.6" stopColor={colors.goals.eat} />
              <Stop offset="1" stopColor="#5BE3AE" />
            </SvgGradient>
          </Defs>
          <Circle cx={RING / 2} cy={RING / 2} r={R} stroke={colors.goals.ringTrack} strokeWidth={STROKE} fill="none" />
          <AnimatedCircle
            cx={RING / 2}
            cy={RING / 2}
            r={R}
            stroke="url(#pointsArc)"
            strokeWidth={STROKE}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${CIRC} ${CIRC}`}
            animatedProps={arcProps}
          />
        </Svg>
        <Text style={{ ...typography.displayNumeric, fontSize: 48, lineHeight: 54, color: colors.text.primary }}>{shown}</Text>
        <Text style={{ ...typography.bodyMedium, color: colors.goals.muted, marginTop: -2 }}>points left</Text>

        {delta ? (
          <MotiView
            key={`${phase}-${loop}`}
            from={{ opacity: 0, translateY: 10, scale: 0.8 }}
            animate={{ opacity: [1, 1, 0], translateY: -RING / 2 - 4, scale: 1 }}
            transition={{ type: "timing", duration: 1300, reduceMotion: ReduceMotion.Never }}
            style={{
              position: "absolute",
              top: RING / 2 - 14,
              backgroundColor: delta.bg,
              borderRadius: 999,
              paddingHorizontal: 12,
              paddingVertical: 4,
            }}
          >
            <Text style={{ ...typography.displayNumeric, fontSize: 18, lineHeight: 22, color: delta.color }}>{delta.text}</Text>
          </MotiView>
        ) : null}
      </View>

      <View style={{ gap: 8 }}>
        <Row
          visible={phase >= 1}
          icon="restaurant"
          gradient={["#3DDC9C", colors.goals.eat]}
          soft={colors.goals.eatSoft}
          label="Chicken salad"
          caption="Lunch"
          value={`−${mealPoints}`}
          valueColor={colors.text.primary}
        />
        <Row
          visible={phase >= 2}
          icon="footsteps"
          gradient={["#8E80FF", colors.goals.move]}
          soft={colors.goals.moveSoft}
          label={`${formatNumber(steps)} steps`}
          caption="Afternoon walk"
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
  gradient: [string, string];
  soft: string;
  label: string;
  caption: string;
  value: string;
  valueColor: string;
}> = ({ visible, icon, gradient, soft, label, caption, value, valueColor }) => (
  <MotiView
    animate={{ opacity: visible ? 1 : 0.28, translateY: visible ? 0 : 4, scale: visible ? 1 : 0.98 }}
    transition={{ type: "spring", damping: 16, stiffness: 180, reduceMotion: ReduceMotion.Never }}
    style={{
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 16,
      backgroundColor: visible ? soft : colors.ui.background,
    }}
  >
    <LinearGradient
      colors={gradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ width: 38, height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center" }}
    >
      <Ionicons name={icon} size={18} color={colors.ui.white} />
    </LinearGradient>
    <View style={{ flex: 1 }}>
      <Text style={{ ...typography.cardTitle, color: colors.text.primary }}>{label}</Text>
      <Text style={{ ...typography.bodyMedium, fontSize: 13, lineHeight: 17, color: colors.goals.muted }}>{caption}</Text>
    </View>
    <Text style={{ ...typography.displayNumeric, fontSize: 22, lineHeight: 26, color: valueColor }}>{value}</Text>
  </MotiView>
);

/** De tre reglerna som små kort i rad under demon */
export const PointsRules: React.FC = () => {
  const rules: { icon: React.ComponentProps<typeof Ionicons>["name"]; title: string; gradient: [string, string] }[] = [
    { icon: "camera", title: "Every food has points", gradient: ["#3DDC9C", colors.goals.eat] },
    { icon: "pie-chart", title: "One budget a day", gradient: ["#F5C24A", "#E0A21E"] },
    { icon: "footsteps", title: "Steps earn you points", gradient: ["#8E80FF", colors.goals.move] },
  ];
  return (
    <View style={{ flexDirection: "row", gap: 10 }}>
      {rules.map((r, i) => (
        <MotiView
          key={r.title}
          from={{ opacity: 0, translateY: 12 }}
          animate={{ opacity: 1, translateY: 0 }}
          transition={{ type: "timing", duration: 380, delay: 250 + i * 120, reduceMotion: ReduceMotion.Never }}
          style={{ ...onboardingCard, flex: 1, padding: 12, gap: 10, alignItems: "flex-start" }}
        >
          <LinearGradient
            colors={r.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center" }}
          >
            <Ionicons name={r.icon} size={17} color={colors.ui.white} />
          </LinearGradient>
          <Text style={{ ...typography.cardTitle, fontSize: 14, lineHeight: 18, color: colors.text.primary }}>{r.title}</Text>
        </MotiView>
      ))}
    </View>
  );
};

export default PointsDemo;
