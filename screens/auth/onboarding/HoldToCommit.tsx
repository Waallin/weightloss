import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import * as haptics from "expo-haptics";
import { colors } from "../../../constants/colors";
import { typography } from "../../../constants/texts";

const SIZE = 184;
const STROKE = 10;
const R = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * R;
const HOLD_MS = 1600;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Håll inne för att lova: ringen fylls på ~1,6 s med lätta haptiska knackningar, släpper man går den tillbaka. */
const HoldToCommit: React.FC<{ onComplete: () => void }> = ({ onComplete }) => {
  const progress = useRef(new Animated.Value(0)).current;
  const value = useRef(0);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const [holding, setHolding] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const id = progress.addListener(({ value: v }) => (value.current = v));
    return () => {
      progress.removeListener(id);
      if (tick.current) clearInterval(tick.current);
    };
  }, [progress]);

  const stopTicks = () => {
    if (tick.current) clearInterval(tick.current);
    tick.current = null;
  };

  const pressIn = () => {
    if (done) return;
    setHolding(true);
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    tick.current = setInterval(() => haptics.impactAsync(haptics.ImpactFeedbackStyle.Soft), 160);
    Animated.timing(progress, {
      toValue: 1,
      duration: HOLD_MS * (1 - value.current),
      easing: Easing.linear,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (!finished) return;
      stopTicks();
      setDone(true);
      setHolding(false);
      haptics.notificationAsync(haptics.NotificationFeedbackType.Success);
      setTimeout(onComplete, 450);
    });
  };

  const pressOut = () => {
    if (done) return;
    stopTicks();
    setHolding(false);
    progress.stopAnimation();
    Animated.timing(progress, { toValue: 0, duration: 250, useNativeDriver: false }).start();
  };

  const dashOffset = progress.interpolate({ inputRange: [0, 1], outputRange: [CIRCUMFERENCE, 0] });

  return (
    <Pressable
      onPressIn={pressIn}
      onPressOut={pressOut}
      accessibilityRole="button"
      accessibilityLabel="Press and hold to commit"
      style={{ alignItems: "center" }}
    >
      <View style={{ width: SIZE, height: SIZE, alignItems: "center", justifyContent: "center" }}>
        <Svg width={SIZE} height={SIZE} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={colors.goals.ringTrack} strokeWidth={STROKE} fill="none" />
          <AnimatedCircle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            stroke={done ? colors.goals.eatRing : colors.ui.primary}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
            strokeDashoffset={dashOffset}
            fill="none"
          />
        </Svg>
        <View
          style={{
            width: SIZE - STROKE * 2 - 24,
            height: SIZE - STROKE * 2 - 24,
            borderRadius: SIZE,
            backgroundColor: done ? colors.goals.eatRing : holding ? colors.ui.primary : colors.ui.white,
            borderWidth: done || holding ? 0 : 1,
            borderColor: colors.ui.cardBorder,
            alignItems: "center",
            justifyContent: "center",
            transform: [{ scale: holding ? 0.96 : 1 }],
          }}
        >
          <Ionicons
            name={done ? "checkmark" : "finger-print"}
            size={done ? 56 : 52}
            color={done || holding ? colors.ui.white : colors.ui.primary}
          />
        </View>
      </View>
      <Text style={{ ...typography.cardTitle, color: colors.goals.muted, marginTop: 14 }}>
        {done ? "Committed" : "Press and hold"}
      </Text>
    </Pressable>
  );
};

export default HoldToCommit;
