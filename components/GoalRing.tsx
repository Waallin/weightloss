import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { AnimatedCircularProgress } from "react-native-circular-progress";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../constants/colors";

interface GoalRingProps {
  /** 0–100 */
  fill: number;
  color: string;
  size?: number;
  width?: number;
  trackColor?: string;
  done?: boolean;
  doneColor?: string;
  /** 0–100: ett andra varv ovanpå det första (t.ex. bonusvarvet 5 000 → 10 000 steg). */
  bonusFill?: number;
  /** Gradient för andra varvet, [start, spets]. Spetsen är alltid slutfärgen. */
  bonusColors?: [string, string];
  children?: React.ReactNode;
}

const SEGMENTS_PER_LAP = 90;

const hexToRgb = (hex: string) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const lerpColor = (a: string, b: string, t: number) => {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};

/** Andra varvet: en vinkel-gradient ritad som korta bågar, med rund start, och en spets med skugga och glöd. */
const BonusLap: React.FC<{
  progress: number;
  size: number;
  width: number;
  colors: [string, string];
}> = ({ progress, size, width, colors: [start, end] }) => {
  if (progress <= 0) return null;
  const c = size / 2;
  const r = (size - width) / 2;
  const sweep = Math.min(progress, 1) * Math.PI * 2;
  const point = (a: number) => ({ x: c + r * Math.sin(a), y: c - r * Math.cos(a) });

  const count = Math.max(1, Math.ceil((sweep / (Math.PI * 2)) * SEGMENTS_PER_LAP));
  const step = sweep / count;
  const segments = Array.from({ length: count }, (_, i) => {
    const a0 = i * step;
    // Liten överlappning så att det inte syns skarvar mellan bågarna
    const a1 = Math.min((i + 1) * step + 0.01, sweep);
    const p0 = point(a0);
    const p1 = point(a1);
    return {
      d: `M ${p0.x} ${p0.y} A ${r} ${r} 0 0 1 ${p1.x} ${p1.y}`,
      color: lerpColor(start, end, (i + 0.5) / count),
    };
  });

  const tip = point(sweep);
  // Skuggan faller lite framför spetsen, så att man ser att ringen går vidare över sig själv
  const shadow = point(sweep + 0.05);
  const capR = width / 2;

  return (
    <Svg width={size} height={size} style={{ position: "absolute" }} pointerEvents="none">
      {segments.map((s, i) => (
        <Path key={i} d={s.d} stroke={s.color} strokeWidth={width} strokeLinecap="butt" fill="none" />
      ))}
      <Circle cx={c} cy={c - r} r={capR} fill={start} />
      <Circle cx={shadow.x} cy={shadow.y} r={capR + 1.5} fill="#1B1340" opacity={0.18} />
      <Circle cx={tip.x} cy={tip.y} r={capR + 2} fill={end} opacity={0.2} />
      <Circle cx={tip.x} cy={tip.y} r={capR} fill={end} />
    </Svg>
  );
};

const GoalRing: React.FC<GoalRingProps> = ({
  fill,
  color,
  size = 116,
  width = 10,
  trackColor = colors.goals.ringTrack,
  done = false,
  doneColor,
  bonusFill = 0,
  bonusColors,
  children,
}) => {
  const clamped = Math.min(Math.max(fill, 0), 100);
  const bonusTarget = Math.min(Math.max(bonusFill, 0), 100) / 100;

  // Animerar andra varvet på samma sätt som första (900 ms)
  const bonusAnim = useRef(new Animated.Value(0)).current;
  const [bonusProgress, setBonusProgress] = useState(0);
  useEffect(() => {
    const id = bonusAnim.addListener(({ value }) => setBonusProgress(value));
    return () => bonusAnim.removeListener(id);
  }, [bonusAnim]);
  useEffect(() => {
    Animated.timing(bonusAnim, {
      toValue: bonusTarget,
      duration: 900,
      delay: bonusTarget > 0 ? 500 : 0,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [bonusTarget, bonusAnim]);

  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <AnimatedCircularProgress
        style={{ position: "absolute" }}
        size={size}
        width={width}
        fill={clamped}
        tintColor={color}
        backgroundColor={trackColor}
        rotation={0}
        lineCap="round"
        duration={900}
      />
      {bonusColors ? (
        <BonusLap progress={bonusProgress} size={size} width={width} colors={bonusColors} />
      ) : null}
      <View style={{ alignItems: "center", justifyContent: "center" }}>
        {children}
      </View>
      {done ? (
        <View
          style={{
            position: "absolute",
            right: 2,
            top: 2,
            width: 30,
            height: 30,
            borderRadius: 15,
            backgroundColor: doneColor ?? color,
            borderWidth: 3,
            borderColor: colors.ui.white,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name="checkmark" size={16} color={colors.ui.white} />
        </View>
      ) : null}
    </View>
  );
};

export default GoalRing;
