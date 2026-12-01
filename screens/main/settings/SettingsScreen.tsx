import { trackMixpanelEvent, resetMixpanel } from "../../../services/mixpanel";
import { analyticsEvents } from "../../../constants/analytics";
import { ScrollView, View, Text, Alert } from "react-native";
import React from "react";
import { globalStyles } from "../../../constants/globalStyles";
import { spacing } from "../../../constants/spacing";
import SettingsItem from "./components/SettingsItem";
import SettingsSection from "./components/SettingsSection";
import Constants from "expo-constants";
import { colors } from "../../../constants/colors";
import { typography } from "../../../constants/texts";
import { NavigationProp, useNavigation } from "@react-navigation/native";
import * as haptics from "expo-haptics";
import useToastStore from "../../../stores/useToastStore";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { deleteDocument } from "../../../services/firebase";
import useUserStore from "../../../stores/useUserStore";
import { RootStackParamList } from "../../navigation/types";
import useTodayDietStore from "../../../stores/useTodayDietStore";
import useTodayProgressStore from "../../../stores/useTodayProgressStore";
import { deleteUser } from "../../../services/firebase";
import GoBackHeaderComponent from "../../../components/GoBackHeaderComponent";
import { deleteFriendData } from "../../../services/friends";
import useFriendsStore from "../../../stores/useFriendsStore";

const SettingsScreen = () => {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { showToast } = useToastStore();
  const { todayDiet, setTodayDiet } = useTodayDietStore();
  const { todayProgress, setTodayProgress } = useTodayProgressStore();
  const { user } = useUserStore();
  const handleDeleteAccount = async () => {

    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);


    Alert.alert("Delete Account", "Are you sure you want to delete your account? This action is irreversible.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete", style: "destructive", onPress: async () => {

          // Vänkod, vänprofil och vänskaper först, medan Firebase-sessionen finns kvar
          await deleteFriendData();
          useFriendsStore.getState().reset();
          const deleted = await deleteUser(user?.email as string);
          if (!deleted) {
            Alert.alert("Couldn't delete account", "Check your connection and try again.");
            return;
          }
          trackMixpanelEvent(analyticsEvents.accountDeleted);
          resetMixpanel();
          await AsyncStorage.clear();

          navigation.navigate("AuthNavigator");
          showToast("Account deleted successfully");
        }
      },
    ]);
  };

  const handlePreferences = () => {
    navigation.navigate("PreferencesScreen");
    console.log("Preferences");
  };

  const renderFriends = () => (
    <SettingsSection label="Friends" delay={60}>
      <SettingsItem
        title="Give a friend a free month 🎁"
        description="Invite friends and follow each other's steps"
        icon="gift-outline"
        onPress={() => navigation.navigate("FriendsScreen", { source: "settings" })}
        last
      />
    </SettingsSection>
  );

  const renderProfileSettings = () => (
    <SettingsSection label="Preferences" delay={100}>
        <SettingsItem
          title="Preferences"
          description="Manage your preferences"
          icon="account-cog-outline"
          onPress={handlePreferences}
          last
        />
    </SettingsSection>
  );

  const renderSupportSettings = () => (
    <SettingsSection label="Support" delay={130}>
      <SettingsItem
        title="Send feedback"
        description="Report a bug or share an idea"
        icon="message-alert-outline"
        onPress={() => navigation.navigate("FeedbackScreen")}
        last
      />
    </SettingsSection>
  );

  const renderAccountSettings = () => (
    <SettingsSection label="Account" delay={160}>
      <SettingsItem
        title="Delete Account"
        description="Delete your account and all your data"
        icon="delete-outline"
        destructive
        onPress={handleDeleteAccount}
        last
      />
    </SettingsSection>
  );

  const renderVersion = () => {
    return (
      <Text
        style={{
          ...typography.small,
          color: colors.text.secondary,
          textAlign: "center",
          marginTop: spacing.sm,
        }}
      >
        Version {Constants.expoConfig?.version}
      </Text>
    );
  };

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        ...globalStyles.scrollContainer,
        gap: spacing.homescreenGap,
      }}
      style={{
        ...globalStyles.container,
      }}
    >
      <GoBackHeaderComponent title="Settings" />
      {renderFriends()}
      {renderProfileSettings()}
      {renderSupportSettings()}
      {renderAccountSettings()}
      {renderVersion()}
    </ScrollView>
  );
};

export default SettingsScreen;
