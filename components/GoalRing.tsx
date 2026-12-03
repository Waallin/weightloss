import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { AnimatedCircularProgress } from "react-native-circular-progress";
import { LinearGradient } from "expo-linear-gradient";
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
  /**
   * Färgstopp för första varvet (premium-läge). Ritas som vinkel-gradient från klockan 12 till spetsen,
   * ljusast i spetsen. Utan den används en vanlig enfärgad ring (`color`).
   */
  gradient?: string[];
  /** 0–100: ett varv ovanpå det första (bonusvarvet). */
  bonusFill?: number;
  /** Färgstopp för bonusvarvet, från start till spets. */
  bonusColors?: string[];
  /** Mjuk färgad glöd under ringen. */
  glowColor?: string;
  children?: React.ReactNode;
}

const SEGMENTS_PER_LAP = 120;

const hexToRgb = (hex: string) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Färg vid t (0–1) längs en lista färgstopp. */
const colorAt = (stops: string[], t: number) => {
  if (stops.length === 1) return stops[0];
  const pos = Math.min(Math.max(t, 0), 1) * (stops.length - 1);
  const i = Math.min(Math.floor(pos), stops.length - 2);
  const a = hexToRgb(stops[i]);
  const b = hexToRgb(stops[i + 1]);
  const f = pos - i;
  const c = a.map((v, k) => Math.round(v + (b[k] - v) * f));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
};

/** Animerar ett värde 0–1 mot target på samma sätt som ringbiblioteket (900 ms). */
const useAnimatedProgress = (target: number, delay: number) => {
  const anim = useRef(new Animated.Value(0)).current;
  const [value, setValue] = useState(0);
  useEffect(() => {
    const id = anim.addListener(({ value: v }) => setValue(v));
    return () => anim.removeListener(id);
  }, [anim]);
  useEffect(() => {
    Animated.timing(anim, {
      toValue: target,
      duration: 900,
      delay: target > 0 ? delay : 0,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [target, anim, delay]);
  return value;
};

/**
 * Ett varv som vinkel-gradient (korta bågar) med rund start och rund spets.
 * `tipShadow` lägger en mjuk skugga framför spetsen, så att varvet ser ut att gå över varvet under.
 */
const GradientLap: React.FC<{
  progress: number;
  size: number;
  width: number;
  stops: string[];
  tipShadow?: boolean;
}> = ({ progress, size, width, stops, tipShadow }) => {
  if (progress <= 0) return null;
  const c = size / 2;
  const r = (size - width) / 2;
  const full = progress >= 1;
  const sweep = Math.min(progress, 1) * Math.PI * 2;
  const point = (a: number) => ({ x: c + r * Math.sin(a), y: c - r * Math.cos(a) });

  const count = Math.max(1, Math.ceil((sweep / (Math.PI * 2)) * SEGMENTS_PER_LAP));
  const step = sweep / count;
  const segments = Array.from({ length: count }, (_, i) => {
    const a0 = i * step;
    // Liten överlappning så att det inte syns skarvar mellan bågarna
    const a1 = Math.min((i + 1) * step + 0.012, sweep);
    const p0 = point(a0);
    const p1 = point(a1);
    return {
      d: `M ${p0.x} ${p0.y} A ${r} ${r} 0 0 1 ${p1.x} ${p1.y}`,
      color: colorAt(stops, (i + 0.5) / count),
    };
  });

  const tip = point(sweep);
  const capR = width / 2;
  // Skugga i två lager framför spetsen: mjukare än en platt prick
  const shadowNear = point(sweep + 0.06);
  const shadowFar = point(sweep + 0.11);

  return (
    <Svg width={size} height={size} style={{ position: "absolute" }} pointerEvents="none">
      {segments.map((s, i) => (
        <Path key={i} d={s.d} stroke={s.color} strokeWidth={width} strokeLinecap="butt" fill="none" />
      ))}
      {!full ? <Circle cx={c} cy={c - r} r={capR} fill={stops[0]} /> : null}
      {tipShadow && !full ? (
        <>
          <Circle cx={shadowFar.x} cy={shadowFar.y} r={capR + 1} fill="#120C2E" opacity={0.08} />
          <Circle cx={shadowNear.x} cy={shadowNear.y} r={capR + 0.5} fill="#120C2E" opacity={0.14} />
        </>
      ) : null}
      {!full ? <Circle cx={tip.x} cy={tip.y} r={capR} fill={stops[stops.length - 1]} /> : null}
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
  gradient,
  bonusFill = 0,
  bonusColors,
  glowColor,
  children,
}) => {
  const clamped = Math.min(Math.max(fill, 0), 100);
  const baseProgress = useAnimatedProgress(gradient ? clamped / 100 : 0, 0);
  const bonusProgress = useAnimatedProgress(Math.min(Math.max(bonusFill, 0), 100) / 100, 500);
  const badgeColor = doneColor ?? color;
  const r = (size - width) / 2;

  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {glowColor && clamped > 0 ? (
        // Färgad glöd under ringen: iOS ritar skuggan efter ringens form
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            width: size,
            height: size,
            shadowColor: glowColor,
            shadowOpacity: 0.5,
            shadowRadius: 12,
            shadowOffset: { width: 0, height: 6 },
          }}
        >
          <Svg width={size} height={size}>
            <Circle cx={size / 2} cy={size / 2} r={r} stroke={trackColor} strokeWidth={width} fill="none" />
          </Svg>
        </View>
      ) : null}

      {gradient ? (
        <>
          <Svg width={size} height={size} style={{ position: "absolute" }} pointerEvents="none">
            <Circle cx={size / 2} cy={size / 2} r={r} stroke={trackColor} strokeWidth={width} fill="none" />
          </Svg>
          <GradientLap progress={baseProgress} size={size} width={width} stops={gradient} />
        </>
      ) : (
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
      )}
      {bonusColors ? (
        <GradientLap progress={bonusProgress} size={size} width={width} stops={bonusColors} tipShadow />
      ) : null}
      <View style={{ alignItems: "center", justifyContent: "center" }}>
        {children}
      </View>
      {done ? (
        <View
          style={{
            position: "absolute",
            right: gradient ? 0 : 2,
            top: gradient ? 0 : 2,
            shadowColor: badgeColor,
            shadowOpacity: gradient ? 0.45 : 0,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 3 },
          }}
        >
          {gradient ? (
            <LinearGradient
              colors={[gradient[gradient.length - 1], badgeColor]}
              start={{ x: 0.15, y: 0 }}
              end={{ x: 0.85, y: 1 }}
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                borderWidth: 3,
                borderColor: colors.ui.white,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="checkmark" size={16} color={colors.ui.white} />
            </LinearGradient>
          ) : (
            <View
              style={{
                width: 30,
                height: 30,
                borderRadius: 15,
                backgroundColor: badgeColor,
                borderWidth: 3,
                borderColor: colors.ui.white,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="checkmark" size={16} color={colors.ui.white} />
            </View>
          )}
        </View>
      ) : null}
    </View>
  );
};

export default GoalRing;
