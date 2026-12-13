import { useCallback, type PropsWithChildren } from "react";
import { useFocusEffect, usePathname } from "expo-router";
import { ActivityIndicator } from "react-native";
import { useI18n } from "../i18n";
import { useAppTheme } from "../theme";
import { useBetaAccess } from "./accessContext";

/** Guard direct links without inserting an extra upsell screen or redirecting a covered tool. */
export function BetaProGate({ children, feature, returnPath }: PropsWithChildren<{ feature: string; returnPath?: string }>) {
  const beta = useBetaAccess();
  const { requirePro } = beta;
  const { t } = useI18n();
  const { theme: { colors } } = useAppTheme();
  const pathname = usePathname();
  const blocked = beta.restricted && beta.ready && !beta.isPro;
  useFocusEffect(useCallback(() => {
    if (blocked) requirePro(feature, returnPath ?? pathname, { replace: true });
  }, [blocked, requirePro, feature, pathname, returnPath]));
  // Wait for verified access or the field-test preference before redirecting on a cold launch.
  if (beta.restricted && (!beta.ready || !beta.isPro)) {
    return <ActivityIndicator accessibilityLabel={t("Checking subscription…")} style={{ flex: 1, backgroundColor: colors.bg }} color={colors.primary} />;
  }
  return <>{children}</>;
}
