import React, { useEffect, useMemo } from "react";
import { Text, View } from "react-native";
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from "react-native-svg";
import Animated, {
  Easing,
  ReduceMotion,
  cancelAnimation,
  interpolate,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { MotiView } from "moti";
import * as Haptics from "expo-haptics";
import { colors } from "../../../constants/colors";
import { typography } from "../../../constants/texts";

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** Tidslinjen, i ms. Allt annat (delmål, målskylt, raderna under) hänger på de här. */
export const JOURNEY_DRAW_DELAY = 450;
export const JOURNEY_DRAW_DURATION = 1500;
export const JOURNEY_DONE_AT = JOURNEY_DRAW_DELAY + JOURNEY_DRAW_DURATION;

const PAD_X = 14;
/** Plats ovanför startpunkten för dagens vikt */
const PAD_TOP = 40;
/** Plats under målpunkten för målskylten */
const PAD_BOTTOM = 70;
const SAMPLES = 120;

export type JourneyMilestone = {
  /** 0–1: hur stor del av viktminskningen som är gjord */
  fraction: number;
  title: string;
  caption: string;
};

type Props = {
  width: number;
  height?: number;
  startLabel: string;
  goalLabel: string;
  goalCaption: string;
  milestones: JourneyMilestone[];
};

type Pt = { x: number; y: number };

const bezier = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt => {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
};

/** Tiden (0–1) det tar för easing out-cubic att nå en viss andel av linjen */
const timeToReach = (p: number) => 1 - Math.cbrt(1 - Math.min(Math.max(p, 0), 1));

/**
 * Resan från dagens vikt till målet: linjen ritas upp, delmålen tänds när linjen passerar dem
 * och målet landar med en skylt och en lugn puls. Allt är en uppskattning i jämnt tempo.
 */
const GoalJourney: React.FC<Props> = ({ width, height = 250, startLabel, goalLabel, goalCaption, milestones }) => {
  const x0 = PAD_X;
  const x1 = width - PAD_X;
  const y0 = PAD_TOP;
  const y1 = height - PAD_BOTTOM;

  const geo = useMemo(() => {
    const p0 = { x: x0, y: y0 };
    const p1 = { x: x0 + (x1 - x0) * 0.35, y: y0 + (y1 - y0) * 0.12 };
    const p2 = { x: x0 + (x1 - x0) * 0.65, y: y1 - (y1 - y0) * 0.12 };
    const p3 = { x: x1, y: y1 };
    const pts: Pt[] = [];
    const cum: number[] = [0];
    for (let i = 0; i <= SAMPLES; i++) {
      pts.push(bezier(p0, p1, p2, p3, i / SAMPLES));
      if (i > 0) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    }
    const length = cum[SAMPLES];
    const path = `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`;
    // Delmålen ligger där kurvan når rätt vikt (y), och tänds när linjen har ritats dit
    const marks = milestones.map((m) => {
      const targetY = y0 + (y1 - y0) * m.fraction;
      const i = Math.max(1, pts.findIndex((p) => p.y >= targetY));
      return { ...m, x: pts[i].x, y: pts[i].y, at: cum[i] / length };
    });
    return { path, area: `${path} L ${x1} ${y1} L ${x0} ${y1} Z`, length, marks };
  }, [x0, x1, y0, y1, milestones]);

  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withDelay(
      JOURNEY_DRAW_DELAY,
      withTiming(1, {
        duration: JOURNEY_DRAW_DURATION,
        easing: Easing.out(Easing.cubic),
        reduceMotion: ReduceMotion.System,
      }),
    );
    const t = setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), JOURNEY_DONE_AT);
    return () => {
      clearTimeout(t);
      cancelAnimation(progress);
    };
  }, [progress]);

  const lineProps = useAnimatedProps(() => ({
    strokeDashoffset: geo.length * (1 - progress.value),
  }));
  const areaProps = useAnimatedProps(() => ({
    fillOpacity: interpolate(progress.value, [0.15, 1], [0, 1], "clamp"),
  }));

  const delayFor = (at: number) => JOURNEY_DRAW_DELAY + JOURNEY_DRAW_DURATION * timeToReach(at);
  const pop = (delay: number) => ({
    from: { opacity: 0, scale: 0.4 },
    animate: { opacity: 1, scale: 1 },
    transition: { type: "spring" as const, damping: 12, stiffness: 180, delay, reduceMotion: ReduceMotion.System },
  });

  return (
    <View style={{ width, height }}>
      <Svg width={width} height={height} style={{ position: "absolute" }}>
        <Defs>
          <LinearGradient id="journeyFill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.goals.eat} stopOpacity={0.24} />
            <Stop offset="1" stopColor={colors.goals.eat} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Line x1={x0} y1={y1} x2={x1} y2={y1} stroke={colors.ui.cardBorder} strokeWidth={1} strokeDasharray="3 5" />
        <AnimatedPath d={geo.area} fill="url(#journeyFill)" animatedProps={areaProps} />
        {/* Spåret linjen ritas ovanpå */}
        <Path d={geo.path} stroke={colors.goals.eatSoft} strokeWidth={4} fill="none" strokeLinecap="round" />
        <AnimatedPath
          d={geo.path}
          stroke={colors.goals.eat}
          strokeWidth={4.5}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${geo.length} ${geo.length}`}
          animatedProps={lineProps}
        />
        <Circle cx={x0} cy={y0} r={7} fill={colors.ui.white} stroke={colors.goals.muted} strokeWidth={3} />
      </Svg>

      {/* Startvikten */}
      <View style={{ position: "absolute", left: x0 - 8, top: 0, flexDirection: "row", alignItems: "baseline", gap: 6 }}>
        <Text style={{ ...typography.captionSemiBold, color: colors.text.primary }}>{startLabel}</Text>
        <Text style={{ ...typography.caption, color: colors.goals.muted }}>Today</Text>
      </View>

      {/* Delmålen */}
      {geo.marks.map((m) => (
        <React.Fragment key={m.title}>
          <MotiView
            {...pop(delayFor(m.at))}
            style={{
              position: "absolute",
              left: m.x - 7,
              top: m.y - 7,
              width: 14,
              height: 14,
              borderRadius: 7,
              backgroundColor: colors.ui.white,
              borderWidth: 3,
              borderColor: colors.goals.eat,
            }}
          />
          <MotiView
            from={{ opacity: 0, translateY: 6 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ type: "timing", duration: 320, delay: delayFor(m.at) + 80, reduceMotion: ReduceMotion.System }}
            style={{ position: "absolute", left: m.x + 4, top: m.y - 46 }}
          >
            <Text style={{ ...typography.captionSemiBold, color: colors.goals.eatSoftText }}>{m.title}</Text>
            <Text style={{ ...typography.caption, color: colors.goals.muted }}>{m.caption}</Text>
          </MotiView>
        </React.Fragment>
      ))}

      {/* Målet: puls, punkt och skylt */}
      <MotiView
        from={{ opacity: 0.45, scale: 1 }}
        animate={{ opacity: 0, scale: 2.6 }}
        transition={{
          type: "timing",
          duration: 1600,
          delay: JOURNEY_DONE_AT + 200,
          loop: true,
          repeatReverse: false,
          reduceMotion: ReduceMotion.System,
        }}
        style={{
          position: "absolute",
          left: x1 - 10,
          top: y1 - 10,
          width: 20,
          height: 20,
          borderRadius: 10,
          backgroundColor: colors.goals.eat,
        }}
      />
      <MotiView
        {...pop(JOURNEY_DONE_AT - 60)}
        style={{
          position: "absolute",
          left: x1 - 10,
          top: y1 - 10,
          width: 20,
          height: 20,
          borderRadius: 10,
          backgroundColor: colors.goals.eat,
          borderWidth: 3,
          borderColor: colors.ui.white,
        }}
      />
      <MotiView
        from={{ opacity: 0, translateY: -8, scale: 0.92 }}
        animate={{ opacity: 1, translateY: 0, scale: 1 }}
        transition={{ type: "spring", damping: 14, stiffness: 160, delay: JOURNEY_DONE_AT + 60, reduceMotion: ReduceMotion.System }}
        style={{
          position: "absolute",
          right: 0,
          top: y1 + 18,
          alignItems: "flex-end",
        }}
      >
        <View
          style={{
            backgroundColor: colors.goals.eat,
            borderRadius: 14,
            paddingVertical: 8,
            paddingHorizontal: 12,
            alignItems: "flex-end",
          }}
        >
          <Text style={{ ...typography.bodySemiBold, color: colors.ui.white }}>{goalLabel}</Text>
          <Text style={{ ...typography.caption, color: colors.ui.white, opacity: 0.9 }}>{goalCaption}</Text>
        </View>
      </MotiView>
    </View>
  );
};

export default React.memo(GoalJourney);

/** En siffra som räknas upp från 0, med en lätt knack när den landar. Ligger inne i en rubrik. */
export const CountUp: React.FC<{ to: number; decimals?: number; suffix?: string; delay?: number; duration?: number }> = ({
  to,
  decimals = 0,
  suffix = "",
  delay = 250,
  duration = 900,
}) => {
  const [value, setValue] = React.useState(0);
  useEffect(() => {
    let raf = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const t = Math.min(1, (now - start) / duration);
      setValue(to * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
      else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    };
    const timer = setTimeout(() => {
      raf = requestAnimationFrame(tick);
    }, delay);
    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [to, delay, duration]);
  const shown = value >= to ? to : value;
  return (
    <Text>
      {shown.toFixed(decimals)}
      {suffix}
    </Text>
  );
};
