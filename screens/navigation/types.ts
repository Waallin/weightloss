import type { PaywallPlacement } from "../../services/paywallGate";
import type { FriendShareSource } from "../../services/friendShare";
export type RecipeDetailLine = {
  id?: string;
  text: string;
};

export type RecipeDetail = {
  id: string;
  title?: string;
  name?: string;
  description?: string;
  imageUrl?: string;
  points?: string;
  kudos?: string;
  ingredients?: RecipeDetailLine[];
  instructions?: RecipeDetailLine[];
};

export type RootStackParamList = {
  MainNavigator: undefined;
  Paywall: { placement?: PaywallPlacement } | undefined;
  AuthNavigator: undefined;
  DietListScreen: { initialTab?: "food" | "recipes" };
  ScanFoodScreen:
    | {
        fromFirstDayGuide?: boolean;
        autoSample?: boolean;
        /** "describe" öppnar textloggning direkt */
        mode?: "photo" | "describe";
        debugImagePath?: string;
        debugHold?: boolean;
      }
    | undefined;
  BarcodeScanScreen:
    | { source?: "diet_list" | "photo_scan"; fromFirstDayGuide?: boolean }
    | undefined;
  FirstDayGuide: { mealLogged?: boolean } | undefined;
  FirstDayDashboard: undefined;
  OnboardingSteps: undefined;
  Day1Preview: undefined;
  TrialReminder: undefined;
  AddDietScreen: undefined;
  ManualFoodScreen: { fromFirstDayGuide?: boolean } | undefined;
  SettingsScreen: undefined;
  FriendsScreen: { action?: "invite" | "code"; source?: FriendShareSource } | undefined;
  /** level: 1 målet, 2 dubbla målet, 3 trippla målet */
  MoveGoalReward: { steps: number; level?: 1 | 2 | 3 };
  ProfileScreen: undefined;
  PreferencesScreen: undefined;
  FeedbackScreen: undefined;
  LogWeightScreen: undefined;
  Auth: { mode?: "restore" } | undefined;
  /** Bara äldre konton med profilePending (skapade före 1.4) */
  ProfileDetails: undefined;
  ArticleScreen: {
    article?: {
      id: number;
      title: string;
      description: string;
      color: string;
    };
  };
  RecipeDetailScreen: { recipe: RecipeDetail };
};

export type AuthStackParamList = {
  Onboarding: undefined;
  Paywall: undefined;
  Auth: { mode?: "restore" } | undefined;
  MainStack: undefined;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
