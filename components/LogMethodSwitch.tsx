import React from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { colors } from "../constants/colors";
import { typography } from "../constants/texts";

export type LogMethod = "photo" | "describe" | "barcode";

const METHODS: { key: LogMethod; label: string; icon: React.ComponentProps<typeof Ionicons>["name"] }[] = [
  { key: "photo", label: "Photo", icon: "camera-outline" },
  { key: "describe", label: "Describe", icon: "create-outline" },
  { key: "barcode", label: "Barcode", icon: "barcode-outline" },
];

type Props = {
  value: LogMethod;
  onChange: (method: LogMethod) => void;
  /** dark = över kameran, light = på ljus bakgrund */
  variant?: "dark" | "light";
  disabled?: boolean;
};

// De tre sätten att logga en måltid, på samma ställe: foto, text och streckkod
const LogMethodSwitch = ({ value, onChange, variant = "dark", disabled }: Props) => {
  const dark = variant === "dark";
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: "row",
        gap: 4,
        padding: 4,
        borderRadius: 22,
        backgroundColor: dark ? "rgba(0,0,0,0.45)" : "#ECECF0",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {METHODS.map((m) => {
        const on = m.key === value;
        const fg = on ? colors.text.primary : dark ? "rgba(255,255,255,0.85)" : colors.goals.muted;
        return (
          <Pressable
            key={m.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on, disabled }}
            accessibilityLabel={m.label}
            disabled={disabled}
            onPress={() => {
              if (on) return;
              Haptics.selectionAsync();
              onChange(m.key);
            }}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 6,
              height: 36,
              paddingHorizontal: 14,
              borderRadius: 18,
              backgroundColor: on ? colors.ui.white : "transparent",
            }}
          >
            <Ionicons name={m.icon} size={16} color={fg} />
            <Text style={{ ...typography.bodySemiBold, fontSize: 14, color: fg }}>{m.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
};

export default LogMethodSwitch;
