import React, { useState } from "react";
import { Alert, Modal, Pressable, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as haptics from "expo-haptics";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import { typography } from "../../../constants/texts";
import { analyticsEvents } from "../../../constants/analytics";
import { Ionicons } from "@expo/vector-icons";
import GoalRing from "../../../components/GoalRing";
import FriendRing, { FLAME, FLAME_SOFT } from "../../../components/friends/FriendRing";
import { removeFriendship } from "../../../services/friends";
import { trackMixpanelEvent } from "../../../services/mixpanel";
import useToastStore from "../../../stores/useToastStore";
import { toMillis } from "../../../utils/toMillis";
import { JOINT_STREAK_MIN, STREAK_STEP_GOAL } from "../../../utils/streak";
import { daysWord, formatSteps, updatedLabel, type FriendView } from "./friendView";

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
      <Pressable style={{ flex: 1, backgroundColor: "rgba(255,255,255,0.72)" }} onPress={onClose} />
      {friend ? (
        <View
          style={{
            backgroundColor: colors.ui.white,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            shadowColor: colors.goals.dark,
            shadowOffset: { width: 0, height: -6 },
            shadowOpacity: 0.12,
            shadowRadius: 24,
            elevation: 12,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.md,
            paddingBottom: Math.max(insets.bottom, spacing.md) + spacing.sm,
            gap: spacing.md,
          }}
        >
          <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: "#E2E1E8" }} />

          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <FriendRing
              name={friend.name}
              color={friend.color}
              steps={friend.stepsToday}
              done={friend.goalDone}
              connected={friend.stepsConnected}
              size={56}
              ringWidth={4}
            />
            <View style={{ flex: 1 }}>
              <Text style={{ ...typography.headline, color: colors.text.primary }} numberOfLines={1}>
                {friend.name}
              </Text>
              {friend.updatedAtMs ? (
                <Text style={{ ...typography.small, fontSize: 13, color: colors.goals.muted }}>
                  {updatedLabel(friend.updatedAtMs)}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={{ flexDirection: "row", gap: 12 }}>
            {/* Dagens steg */}
            <View
              style={{
                flex: 1.15,
                backgroundColor: "#F8F7FD",
                borderRadius: 22,
                paddingVertical: spacing.md,
                alignItems: "center",
                gap: 10,
              }}
            >
              <GoalRing
                fill={friend.stepsConnected ? Math.min(friend.stepsToday / STREAK_STEP_GOAL, 1) * 100 : 0}
                color={colors.goals.moveRing}
                size={118}
                width={10}
                done={friend.goalDone}
                doneColor={colors.goals.move}
              >
                <Text
                  style={{
                    ...typography.displayNumeric,
                    fontSize: 24,
                    lineHeight: 30,
                    fontVariant: ["tabular-nums"],
                    color: colors.text.primary,
                  }}
                >
                  {friend.stepsConnected ? formatSteps(friend.stepsToday) : "—"}
                </Text>
                <Text style={{ ...typography.small, fontSize: 12, color: colors.goals.muted }}>
                  {friend.stepsConnected ? `of ${formatSteps(STREAK_STEP_GOAL)}` : "no steps"}
                </Text>
              </GoalRing>
              <Text style={{ ...typography.bodySemiBold, fontSize: 14, color: friend.goalDone ? colors.goals.move : colors.goals.muted }}>
                {!friend.stepsConnected
                  ? "Step tracking off"
                  : friend.goalDone
                    ? "Goal reached today"
                    : `${formatSteps(Math.max(STREAK_STEP_GOAL - friend.stepsToday, 0))} to go`}
              </Text>
            </View>

            {/* Steg-streak */}
            <View
              style={{
                flex: 1,
                backgroundColor: FLAME_SOFT,
                borderRadius: 22,
                padding: spacing.md,
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
              }}
            >
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  backgroundColor: colors.ui.white,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="flame" size={26} color={friend.streak > 0 ? FLAME : "#D9C9BC"} />
              </View>
              <Text
                style={{
                  ...typography.displayNumeric,
                  fontSize: 34,
                  lineHeight: 40,
                  fontVariant: ["tabular-nums"],
                  color: friend.streak > 0 ? "#7A3A0A" : "#B9A898",
                }}
              >
                {friend.streak}
              </Text>
              <Text style={{ ...typography.bodySemiBold, fontSize: 13, color: "#9A5A2A", textAlign: "center" }}>
                {daysWord(friend.streak)} in a row
              </Text>
              <Text style={{ ...typography.small, fontSize: 12, color: "#B07A50", textAlign: "center" }}>
                {formatSteps(STREAK_STEP_GOAL)}+ steps a day
              </Text>
            </View>
          </View>

          {friend.joint >= JOINT_STREAK_MIN ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                backgroundColor: colors.goals.moveSoft,
                borderRadius: 16,
                paddingVertical: 12,
                paddingHorizontal: 14,
              }}
            >
              <Ionicons name="people" size={18} color={colors.goals.move} />
              <Text style={{ flex: 1, ...typography.bodyMedium, fontSize: 14, color: colors.goals.dark }}>
                You've both hit your steps{" "}
                <Text style={{ fontFamily: typography.bodySemiBold.fontFamily }}>{friend.joint} days in a row</Text>
              </Text>
            </View>
          ) : null}

          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
            <Ionicons name="lock-closed" size={12} color={colors.goals.muted} />
            <Text style={{ ...typography.small, fontSize: 12, color: colors.goals.muted }}>
              Friends only see steps and streaks. Never weight, food or points.
            </Text>
          </View>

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
