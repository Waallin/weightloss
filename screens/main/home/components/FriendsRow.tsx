import React, { useMemo, useState } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { NavigationProp, useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import * as haptics from "expo-haptics";
import { colors } from "../../../../constants/colors";
import { spacing } from "../../../../constants/spacing";
import { typography } from "../../../../constants/texts";
import { analyticsEvents } from "../../../../constants/analytics";
import { RootStackParamList } from "../../../navigation/types";
import FriendAvatar from "../../../../components/friends/FriendAvatar";
import useFriendsStore from "../../../../stores/useFriendsStore";
import { myUid } from "../../../../services/friends";
import { shareFriendCode } from "../../../../services/friendShare";
import { trackMixpanelEvent } from "../../../../services/mixpanel";
import FriendSheet from "../../friends/FriendSheet";
import { bestJoint, buildFriendViews, jointLine, shortSteps, type FriendView } from "../../friends/friendView";

const CARD_RADIUS = 24;
const cardStyle = {
  backgroundColor: colors.ui.white,
  borderRadius: CARD_RADIUS,
  padding: spacing.md,
  shadowColor: colors.goals.dark,
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.06,
  shadowRadius: 24,
  elevation: 4,
};

type Target = "friend" | "invite" | "see_all" | "have_code" | "request";

/** Vännerna på hemskärmen: profilbilder med 🔥 och ✅/⏳, eller ett inbjudningskort utan vänner. */
const FriendsRow = () => {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { myProfile, friendships, profiles } = useFriendsStore();
  const [open, setOpen] = useState<FriendView | null>(null);
  const me = myUid();

  const views = useMemo(
    () => (me ? buildFriendViews(friendships, profiles, me, myProfile) : []),
    [friendships, profiles, me, myProfile],
  );
  const incoming = me ? friendships.filter((f) => f.status === "pending" && f.requestedBy !== me) : [];
  const outgoing = me ? friendships.filter((f) => f.status === "pending" && f.requestedBy === me) : [];
  const joint = bestJoint(views);

  if (!me || myProfile === undefined) return null;

  const tapped = (target: Target) => {
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    void trackMixpanelEvent(analyticsEvents.friendsRowTapped, { target, friends_count: views.length });
  };

  const invite = (source: "home_empty" | "home_row") => {
    tapped("invite");
    if (myProfile) void shareFriendCode(myProfile.friendCode, source);
    else navigation.navigate("FriendsScreen", { action: "invite", source });
  };

  const requestChip = incoming.length > 0 && (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => {
        tapped("request");
        navigation.navigate("FriendsScreen", undefined);
      }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        backgroundColor: colors.goals.eatSoft,
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 12,
      }}
    >
      <Text style={{ flex: 1, ...typography.bodySemiBold, color: colors.goals.eatSoftText }} numberOfLines={1}>
        {incoming.length === 1
          ? `${incoming[0].requesterName} wants to be friends`
          : `${incoming.length} friend requests`}
      </Text>
      <Text style={{ ...typography.bodySemiBold, color: colors.goals.eat }}>Review</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.goals.eat} />
    </TouchableOpacity>
  );

  // Inga vänner än: inbjudningskort
  if (views.length === 0) {
    return (
      <View style={{ ...cardStyle, gap: 12 }}>
        {requestChip}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: "#FFF4EC",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontSize: 22 }}>👯</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ ...typography.bodySemiBold, fontSize: 16, color: colors.text.primary }}>
              Kudoo is easier with a friend
            </Text>
            <Text style={{ ...typography.body, fontSize: 14, color: colors.goals.muted, marginTop: 2 }}>
              {outgoing.length > 0
                ? `Waiting for ${outgoing[0].recipientName} to accept.`
                : "See each other's steps and step streak. Never weight or food."}
            </Text>
          </View>
        </View>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => invite("home_empty")}
          style={{
            height: 46,
            borderRadius: 14,
            backgroundColor: colors.goals.dark,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ ...typography.bodySemiBold, fontSize: 16, color: colors.ui.white }}>Invite a friend</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => {
            tapped("have_code");
            navigation.navigate("FriendsScreen", { action: "code", source: "home_empty" });
          }}
          style={{ height: 32, alignItems: "center", justifyContent: "center" }}
        >
          <Text style={{ ...typography.cardTitle, color: colors.goals.muted }}>I have a friend code</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={{ ...cardStyle, paddingHorizontal: 0, gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: spacing.md }}>
        <Text style={{ ...typography.cardTitle, color: colors.text.primary }}>Friends</Text>
        <TouchableOpacity
          hitSlop={10}
          onPress={() => {
            tapped("see_all");
            navigation.navigate("FriendsScreen", undefined);
          }}
          style={{ flexDirection: "row", alignItems: "center", gap: 2 }}
        >
          <Text style={{ ...typography.bodySemiBold, color: colors.goals.muted }}>See all</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.goals.muted} />
        </TouchableOpacity>
      </View>
      {requestChip ? <View style={{ paddingHorizontal: spacing.md }}>{requestChip}</View> : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: spacing.md, gap: 14 }}
      >
        {views.map((v) => (
          <TouchableOpacity
            key={v.uid}
            activeOpacity={0.8}
            accessibilityLabel={`${v.name}, ${v.stepsToday} steps today, ${v.streak} day step streak`}
            onPress={() => {
              tapped("friend");
              setOpen(v);
            }}
            style={{ width: 64, alignItems: "center", gap: 4 }}
          >
            <FriendAvatar name={v.name} color={v.color} status={v.goalDone ? "done" : undefined} />
            <Text numberOfLines={1} style={{ ...typography.small, color: colors.text.primary, marginTop: 2 }}>
              {v.name}
            </Text>
            <Text style={{ ...typography.captionSemiBold, color: v.goalDone ? colors.goals.move : colors.goals.muted }}>
              👟 {v.stepsConnected ? shortSteps(v.stepsToday) : "–"}
            </Text>
            <Text style={{ ...typography.captionSemiBold, color: v.streak > 0 ? colors.text.primary : colors.goals.muted }}>
              🔥 {v.streak}
            </Text>
          </TouchableOpacity>
        ))}
        <TouchableOpacity
          activeOpacity={0.8}
          accessibilityLabel="Invite a friend"
          onPress={() => invite("home_row")}
          style={{ width: 64, alignItems: "center", gap: 4 }}
        >
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              borderWidth: 2,
              borderStyle: "dashed",
              borderColor: colors.goals.moveSoftBorder,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="add" size={24} color={colors.goals.move} />
          </View>
          <Text style={{ ...typography.small, color: colors.goals.move, marginTop: 2 }}>Invite</Text>
        </TouchableOpacity>
      </ScrollView>
      {joint ? (
        <Text style={{ ...typography.bodyMedium, color: colors.text.primary, paddingHorizontal: spacing.md }}>
          {jointLine(joint)}
        </Text>
      ) : null}
      <FriendSheet friend={open} friendsCount={views.length} onClose={() => setOpen(null)} />
    </View>
  );
};

export default FriendsRow;
