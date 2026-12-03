import { ScrollView, Text, View } from "react-native";
import React, { useEffect, useState } from "react";
import { getOffersEnabled, setOffersEnabled } from "../../../services/notifications";
import SwitchItem from "./components/SwitchItem";
import SettingsSection, {
  SETTINGS_ICON_SIZE,
  settingsRowStyle,
} from "./components/SettingsSection";
import { globalStyles } from "../../../constants/globalStyles";
import { spacing } from "../../../constants/spacing";
import GoBackHeaderComponent from "../../../components/GoBackHeaderComponent";
import UnitToggle from "../../../components/UnitToggle";
import useUnitsStore from "../../../stores/useUnitsStore";
import { colors } from "../../../constants/colors";
import { kcalLabels, typography } from "../../../constants/texts";
import useDisplayStore from "../../../stores/useDisplayStore";
import { trackMixpanelEvent, setMixpanelPeopleProperty } from "../../../services/mixpanel";
import { FOOD_DISPLAY_MODES, FoodDisplayMode } from "../../../stores/useDisplayStore";
import { analyticsEvents } from "../../../constants/analytics";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";

const PreferencesScreen = () => {
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [offersEnabled, setOffersEnabledState] = useState(true);

  useEffect(() => {
    getOffersEnabled().then(setOffersEnabledState);
  }, []);

  const handleOffersChange = (enabled: boolean) => {
    setOffersEnabledState(enabled);
    setOffersEnabled(enabled).catch((error) =>
      console.log("Could not save offers setting:", error)
    );
  };
  const { heightUnit, weightUnit, setHeightUnit, setWeightUnit } =
    useUnitsStore();
  const { displayMode, setDisplayMode } = useDisplayStore();

  const handleDisplayModeChange = (mode: FoodDisplayMode) => {
    const previous = displayMode;
    setDisplayMode(mode);
    trackMixpanelEvent(analyticsEvents.foodDisplayModeChanged, { mode, previous_mode: previous });
    setMixpanelPeopleProperty("food_display_mode", mode);
  };

  const renderUnitRow = ({
    title,
    description,
    icon,
    last,
    children,
    below,
  }: {
    title: string;
    description: string;
    icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
    last?: boolean;
    children?: React.ReactNode;
    /** Kontroll på egen rad under texten (för breda val) */
    below?: React.ReactNode;
  }) => {
    const row = (
      <View
        style={
          below
            ? { flexDirection: "row", alignItems: "center", gap: spacing.md }
            : { ...settingsRowStyle(last), paddingRight: spacing.sm }
        }
      >
        <View
          style={{
            width: SETTINGS_ICON_SIZE,
            height: SETTINGS_ICON_SIZE,
            borderRadius: 14,
            backgroundColor: colors.goals.eatSoft,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <MaterialCommunityIcons
            name={icon}
            size={22}
            color={colors.goals.eat}
          />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            numberOfLines={1}
            style={{ ...typography.cardTitle, color: colors.text.primary }}
          >
            {title}
          </Text>
          <Text
            numberOfLines={2}
            style={{
              ...typography.small,
              color: colors.goals.muted,
              marginTop: 2,
            }}
          >
            {description}
          </Text>
        </View>
        {children}
      </View>
    );
    if (!below) return row;
    return (
      <View style={{ ...settingsRowStyle(last), flexDirection: "column", alignItems: "stretch", gap: 12 }}>
        {row}
        {below}
      </View>
    );
  };

  const renderPreferencesSection = () => {
    return (
      <SettingsSection delay={100}>
        <SwitchItem
          title="Notifications"
          description="Receive notifications for new updates and important information"
          icon="bell"
          value={notificationsEnabled}
          onValueChange={setNotificationsEnabled}
        />
        <SwitchItem
          title="Tips & offers"
          description="Special offers from Kudoo, like a free month"
          icon="gift-outline"
          value={offersEnabled}
          onValueChange={handleOffersChange}
        />
        {renderUnitRow({
          title: kcalLabels.settingTitle,
          description: kcalLabels.settingDescription,
          icon: "fire",
          below: (
            <UnitToggle
              options={FOOD_DISPLAY_MODES}
              labels={kcalLabels.modeOptions}
              value={displayMode}
              onChange={handleDisplayModeChange}
              fill
            />
          ),
        })}
        {renderUnitRow({
          title: "Height",
          description: "Show height in feet or centimeters",
          icon: "human-male-height",
          children: (
            <UnitToggle
              options={["ft", "cm"] as const}
              value={heightUnit}
              onChange={setHeightUnit}
            />
          ),
        })}
        {renderUnitRow({
          title: "Weight",
          description: "Show weight in pounds or kilograms",
          icon: "weight",
          last: true,
          children: (
            <UnitToggle
              options={["lb", "kg"] as const}
              value={weightUnit}
              onChange={setWeightUnit}
            />
          ),
        })}
      </SettingsSection>
    );
  };
  return (
    <ScrollView
      contentContainerStyle={{
        ...globalStyles.scrollContainer,
        gap: spacing.homescreenGap,
      }}
      showsVerticalScrollIndicator={false}
      style={{
        ...globalStyles.container,
      }}
    >
      <GoBackHeaderComponent title="Preferences" />
      {renderPreferencesSection()}
    </ScrollView>
  );
};

export default PreferencesScreen;
