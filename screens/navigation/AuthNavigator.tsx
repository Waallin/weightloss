import { createStackNavigator } from "@react-navigation/stack";
import AuthScreen from "../auth/AuthScreen";
import { MainStack } from "./MainStack";
import OnboardingFlowScreen from "../auth/onboarding/OnboardingFlowScreen";
import PaywallScreen from "../auth/PaywallScreen";
import MainNavigator from "./MainNavigator";

const Stack = createStackNavigator();

// Nya användare: onboardingen 1.4 (frågor, plan) och sedan MainStack (första måltiden, steg, påminnelse, betalvägg).
// "Auth" används bara för "Already have an account? Sign in".
export const AuthNavigator = () => {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="Onboarding"
        component={OnboardingFlowScreen}
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen
        name="Paywall"
        component={PaywallScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Auth"
        component={AuthScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="MainStack"
        component={MainStack}
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen
        name="MainNavigator"
        component={MainNavigator}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
};
