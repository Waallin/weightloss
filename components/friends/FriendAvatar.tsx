import React from "react";
import { Text, View } from "react-native";
import { colors } from "../../constants/colors";
import { typography } from "../../constants/texts";
import { initialOf } from "../../utils/friendCode";

/** Initial på färgad cirkel, med ✅/⏳ i hörnet när `status` är satt. */
const FriendAvatar = ({
  name,
  color,
  size = 52,
  status,
}: {
  name?: string | null;
  color?: string;
  size?: number;
  status?: "logged" | "waiting";
}) => (
  <View style={{ width: size, height: size }}>
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color ?? colors.goals.dark,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          ...typography.bodySemiBold,
          fontSize: Math.round(size * 0.42),
          lineHeight: Math.round(size * 0.56),
          color: colors.ui.white,
        }}
      >
        {initialOf(name)}
      </Text>
    </View>
    {status ? (
      <View
        style={{
          position: "absolute",
          right: -3,
          bottom: -3,
          width: Math.round(size * 0.42),
          height: Math.round(size * 0.42),
          borderRadius: size,
          backgroundColor: colors.ui.white,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ fontSize: Math.round(size * 0.26) }}>{status === "logged" ? "✅" : "⏳"}</Text>
      </View>
    ) : null}
  </View>
);

export default FriendAvatar;
