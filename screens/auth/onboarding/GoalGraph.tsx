import React from "react";
import { Text, View } from "react-native";
import Svg, { Circle, Defs, Line, LinearGradient, Path, Stop } from "react-native-svg";
import { colors } from "../../../constants/colors";
import { typography } from "../../../constants/texts";

type Props = {
  width: number;
  height?: number;
  startLabel: string;
  goalLabel: string;
  /** Under x-axeln till vänster och höger, t.ex. "Today" och "27 April" */
  startCaption?: string;
  goalCaption?: string;
  /** 0–1: var på tidsaxeln en händelse (jul, semester) ligger, med etikett */
  marker?: { at: number; label: string } | null;
};

const PAD_X = 14;
const PAD_TOP = 18;
const PAD_BOTTOM = 14;

/**
 * Enkel kurva från dagens vikt till målet i jämnt tempo. Inga skalor eller löften:
 * den visar riktningen, och texten under grafen säger att det är en uppskattning.
 */
const GoalGraph: React.FC<Props> = ({
  width,
  height = 170,
  startLabel,
  goalLabel,
  startCaption,
  goalCaption,
  marker,
}) => {
  const x0 = PAD_X;
  const x1 = width - PAD_X;
  const y0 = PAD_TOP;
  const y1 = height - PAD_BOTTOM;
  // Jämnt tempo, med mjuka ändar så att linjen inte ser ut som en brant
  const path = `M ${x0} ${y0} C ${x0 + (x1 - x0) * 0.35} ${y0 + (y1 - y0) * 0.12}, ${
    x0 + (x1 - x0) * 0.65
  } ${y1 - (y1 - y0) * 0.12}, ${x1} ${y1}`;
  const area = `${path} L ${x1} ${height} L ${x0} ${height} Z`;
  const markerX = marker ? x0 + (x1 - x0) * Math.min(Math.max(marker.at, 0.08), 0.92) : 0;

  return (
    <View style={{ width }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
        <Text style={{ ...typography.captionSemiBold, color: colors.text.primary }}>{startLabel}</Text>
        <Text style={{ ...typography.captionSemiBold, color: colors.goals.eat }}>{goalLabel}</Text>
      </View>
      <Svg width={width} height={height}>
        <Defs>
          <LinearGradient id="goalFill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.goals.eat} stopOpacity={0.22} />
            <Stop offset="1" stopColor={colors.goals.eat} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Line x1={x0} y1={y1} x2={x1} y2={y1} stroke={colors.ui.cardBorder} strokeWidth={1} />
        <Path d={area} fill="url(#goalFill)" />
        <Path d={path} stroke={colors.goals.eat} strokeWidth={4} fill="none" strokeLinecap="round" />
        {marker ? (
          <Line
            x1={markerX}
            y1={4}
            x2={markerX}
            y2={height}
            stroke={colors.goals.move}
            strokeWidth={1.5}
            strokeDasharray="4 4"
          />
        ) : null}
        <Circle cx={x0} cy={y0} r={7} fill={colors.ui.white} stroke={colors.goals.muted} strokeWidth={3} />
        <Circle cx={x1} cy={y1} r={8} fill={colors.goals.eat} stroke={colors.ui.white} strokeWidth={3} />
      </Svg>
      {marker ? (
        <Text
          style={{
            ...typography.captionSemiBold,
            color: colors.goals.move,
            position: "absolute",
            top: 26,
            left: Math.min(Math.max(markerX + 6, 0), width - 120),
            width: 120,
          }}
          numberOfLines={2}
        >
          {marker.label}
        </Text>
      ) : null}
      {startCaption || goalCaption ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 6 }}>
          <Text style={{ ...typography.caption, color: colors.goals.muted }}>{startCaption}</Text>
          <Text style={{ ...typography.caption, color: colors.goals.muted }}>{goalCaption}</Text>
        </View>
      ) : null}
    </View>
  );
};

export default React.memo(GoalGraph);
