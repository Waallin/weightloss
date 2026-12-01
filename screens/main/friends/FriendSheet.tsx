import React, { useState } from "react";
import { Alert, Modal, Pressable, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as haptics from "expo-haptics";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import { typography } from "../../../constants/texts";
import { analyticsEvents } from "../../../constants/analytics";
import FriendAvatar from "../../../components/friends/FriendAvatar";
import { removeFriendship } from "../../../services/friends";
import { trackMixpanelEvent } from "../../../services/mixpanel";
import useToastStore from "../../../stores/useToastStore";
import { toMillis } from "../../../utils/toMillis";
import { JOINT_STREAK_MIN, STREAK_STEP_GOAL } from "../../../utils/streak";
import { daysWord, formatSteps, jointLine, updatedLabel, type FriendView } from "./friendView";

/** Vänkort: namn, streak, dagens status, gemensam streak och "Remove friend". */
const FriendSheet = ({
  friend,
  friendsCount,
  onClose,
}: {
  friend: FriendView | null;
  friendsCount: number;
  onClose: () => void;
}) => {
  const insets = useSafeAreaInsets();
  const { showToast } = useToastStore();
  const [busy, setBusy] = useState(false);

  const handleRemove = () => {
    if (!friend) return;
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    Alert.alert(
      `Remove ${friend.name}?`,
      "You will stop seeing each other's streak. You can add each other again with your friend codes.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            try {
              await removeFriendship(friend.friendship.id);
              const since = toMillis(friend.friendship.acceptedAt ?? friend.friendship.createdAt);
              void trackMixpanelEvent(analyticsEvents.friendRemoved, {
                friends_count: Math.max(friendsCount - 1, 0),
                ...(since != null ? { friendship_days: Math.floor((Date.now() - since) / 86_400_000) } : {}),
              });
              showToast(`${friend.name} removed`);
              onClose();
            } catch {
              Alert.alert("Couldn't remove", "Check your connection and try again.");
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  };

  return (
    <Modal visible={!!friend} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: "rgba(46,42,79,0.35)" }} onPress={onClose} />
      {friend ? (
        <View
          style={{
            backgroundColor: colors.ui.white,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.md,
            paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.sm,
            gap: spacing.md,
          }}
        >
          <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: "#E2E1E8" }} />
          <View style={{ alignItems: "center", gap: spacing.sm }}>
            <FriendAvatar name={friend.name} color={friend.color} size={72} />
            <Text style={{ ...typography.headline, color: colors.text.primary }}>{friend.name}</Text>
          </View>

          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            <View
              style={{
                flex: 1,
                backgroundColor: friend.goalDone ? colors.goals.moveSoft : "#F2F2F4",
                borderRadius: 18,
                padding: spacing.md,
                alignItems: "center",
              }}
            >
              <Text style={{ fontSize: 26 }}>{friend.goalDone ? "✅" : "👟"}</Text>
              <Text style={{ ...typography.headline, color: colors.text.primary, marginTop: 2 }}>
                {friend.stepsConnected ? formatSteps(friend.stepsToday) : "—"}
              </Text>
              <Text style={{ ...typography.small, color: colors.goals.muted, textAlign: "center" }}>
                {!friend.stepsConnected
                  ? "No step tracking"
                  : friend.goalDone
                    ? "steps · goal reached"
                    : `steps · ${formatSteps(Math.max(STREAK_STEP_GOAL - friend.stepsToday, 0))} to go`}
              </Text>
            </View>
            <View style={{ flex: 1, backgroundColor: "#FFF4EC", borderRadius: 18, padding: spacing.md, alignItems: "center" }}>
              <Text style={{ fontSize: 26 }}>🔥</Text>
              <Text style={{ ...typography.headline, color: colors.text.primary, marginTop: 2 }}>
                {friend.streak} {daysWord(friend.streak)}
              </Text>
              <Text style={{ ...typography.small, color: colors.goals.muted, textAlign: "center" }}>
                in a row with 5,000+ steps
              </Text>
            </View>
          </View>

          {friend.updatedAtMs ? (
            <Text style={{ ...typography.small, color: colors.goals.muted, textAlign: "center", marginTop: -spacing.xs }}>
              {updatedLabel(friend.updatedAtMs)}
            </Text>
          ) : null}

          {friend.joint >= JOINT_STREAK_MIN ? (
            <Text style={{ ...typography.bodySemiBold, color: colors.text.primary, textAlign: "center" }}>
              {jointLine(friend)}
            </Text>
          ) : null}

          <Text style={{ ...typography.small, color: colors.goals.muted, textAlign: "center" }}>
            Friends only see each other's steps and step streak. Never weight, food or points.
          </Text>

          <TouchableOpacity
            activeOpacity={0.7}
            disabled={busy}
            onPress={handleRemove}
            style={{ height: 44, alignItems: "center", justifyContent: "center" }}
          >
            <Text style={{ ...typography.bodySemiBold, color: colors.ui.delete }}>Remove friend</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </Modal>
  );
};

export default FriendSheet;
