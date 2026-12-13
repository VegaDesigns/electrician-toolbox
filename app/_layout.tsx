import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ThemeProvider, useAppTheme } from "../src/theme";
import { BackupBoundary } from "../src/components/BackupBoundary";
import { BackupNotice } from "../src/components/BackupNotice";
import { LanguageProvider } from "../src/i18n";
import { PurchasesProvider } from "../src/components/PurchasesProvider";
import { BetaAccessProvider } from "../src/beta";
import { DailyQuizProvider } from "../src/screens/learnPractice/DailyQuizProvider";

export default function RootLayout() {
  return <BetaAccessProvider><PurchasesProvider><BackupBoundary><ThemeProvider><LanguageProvider><DailyQuizProvider><ThemedNavigation /></DailyQuizProvider></LanguageProvider></ThemeProvider></BackupBoundary></PurchasesProvider></BetaAccessProvider>;
}

function ThemedNavigation() {
  const { theme: { colors: Colors, mode } } = useAppTheme();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: Colors.bg }}>
      <SafeAreaProvider>
        <Stack screenOptions={{ headerShown: false, gestureEnabled: false, fullScreenGestureEnabled: false, contentStyle: { backgroundColor: Colors.bg } }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="settings" options={{ presentation: "modal" }} />
          <Stack.Screen name="pro" />
          <Stack.Screen name="help" />
          <Stack.Screen name="backup" />
          <Stack.Screen name="workpad" />
          <Stack.Screen name="bending" />
          <Stack.Screen name="panel-colors" />
          <Stack.Screen name="conduit-fill" />
          <Stack.Screen name="box-fill" />
          <Stack.Screen name="wire-guide" />
          <Stack.Screen name="trade-talk" />
          <Stack.Screen name="learn-practice" />
          <Stack.Screen name="learn-practice/simple-circuit" />
          <Stack.Screen name="learn-practice/[lessonId]" />
          <Stack.Screen name="learn-practice/[lessonId]/quiz" />
          <Stack.Screen name="job-board" />
        </Stack>
        <BackupNotice />
        <StatusBar style={mode === "dark" ? "light" : "dark"} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
