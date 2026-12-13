import { useMeasurementI18n } from "../../screens/bending/measurementI18n";
import { FeedbackPressable as Pressable } from "../FeedbackPressable";
import { Space , Radius, FontSize, Fonts } from "../../theme/tokens";
import { defineStyles } from "../../theme";
import React from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import type { CalcHistoryItem } from "../../utils/storage/calcHistory";

type Props = {
  pinLimitReached?: boolean;
  undoCount: number;
  onUndo: () => void;
  error: string;
  visible: boolean;
  items: CalcHistoryItem[];
  onClose: () => void;
  onClear: () => void;
  onDeleteItem: (id: string) => void;
  onSelectItem: (item: CalcHistoryItem) => void;
  onToggleFavorite: (id: string) => void;
};

export default function HistoryDrawer({
  pinLimitReached = false,
  undoCount, onUndo, error,
  visible,
  items,
  onClose,
  onClear,
  onDeleteItem,
  onSelectItem,
  onToggleFavorite,
}: Props) {
  const { t, locale } = useMeasurementI18n();
  const styles = useStyles();

  const savedItems = items.filter((item) => item.isFavorite);
  const recentItems = items.filter((item) => !item.isFavorite);

  const hasItems = items.length > 0;
  const hasRecentItems = recentItems.length > 0;

  function renderHistoryCard(item: CalcHistoryItem) {
    const isSaved = !!item.isFavorite;

    return (
      <View key={item.id} style={styles.card}>
        <Pressable
          accessibilityLabel={t(`Use calculation ${item.expression}, result ${item.result}`)}
          accessibilityRole="button"
          onPress={() => onSelectItem(item)}
          style={({ pressed }) => [styles.cardMain, pressed && styles.pressed]}
        >
          <Text style={styles.expression} numberOfLines={1}>
            {item.expression}
          </Text>

          <Text style={styles.result} numberOfLines={1}>
            {item.result}
          </Text>

          <Text style={styles.timestamp}>
            {formatHistoryTime(item.createdAt, locale)}
          </Text>
        </Pressable>

        <View style={styles.actionsColumn}>
          <Pressable
            accessibilityLabel={t(isSaved ? "Remove from saved" : "Save calculation") + (!isSaved && pinLimitReached ? " · Pro" : "")}
            accessibilityRole="button"
            onPress={() => onToggleFavorite(item.id)}
            style={({ pressed }) => [
              styles.favoriteButton,
              isSaved && styles.favoriteButtonActive,
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[
                styles.favoriteText,
                isSaved && styles.favoriteTextActive,
              ]}
            >
              {t(isSaved ? "★" : "☆")}{!isSaved && pinLimitReached ? " Pro" : ""}
            </Text>
          </Pressable>

          {!isSaved && (
            <Pressable
              accessibilityLabel={t(`Delete calculation ${item.expression}`)}
              accessibilityRole="button"
              onPress={() => onDeleteItem(item.id)}
              style={({ pressed }) => [
                styles.deleteButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.deleteText}>{t("Delete")}</Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <SafeAreaProvider>
      <SafeAreaView edges={["top", "bottom"]} style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} feedback="none" />

        <View style={styles.sheet}>
          <View style={styles.handle} />

          <View style={styles.headerRow}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title}>{t("History")}</Text>
              <Text style={styles.subtitle}>
                {t(`${savedItems.length} saved`)} · {t(`${recentItems.length} recent`)}
              </Text>
            </View>

            <Pressable
              accessibilityLabel={t("Close calculation history")}
              accessibilityRole="button"
              onPress={onClose}
              style={styles.closeButton}
            >
              <Text style={styles.closeText}>{t("Done")}</Text>
            </Pressable>
          </View>

          {!hasItems ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>{t("No history yet")}</Text>
              <Text style={styles.emptyText}>{t("Completed calculations will show up here.")}</Text>
            </View>
          ) : (
            <>
              <ScrollView
                style={styles.list}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
              >
                {savedItems.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>{t("Saved")}</Text>
                    {savedItems.map(renderHistoryCard)}
                  </View>
                )}

                {recentItems.length > 0 && (
                  <View style={styles.section}>
                    <Text style={styles.sectionTitle}>{t("Recent")}</Text>
                    {recentItems.map(renderHistoryCard)}
                  </View>
                )}
              </ScrollView>

              {hasRecentItems && (
                <Pressable
                  accessibilityLabel={t("Clear recent calculation history")}
                  accessibilityRole="button"
                  onPress={onClear}
                  style={({ pressed }) => [
                    styles.clearButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.clearText}>{t("Clear Recent")}</Text>
                </Pressable>
              )}
            </>
          )}
          {error ? <Text accessibilityRole="alert" style={styles.errorText}>{t(error)}</Text> : null}
          {undoCount > 0 ? (
            <View style={styles.undoRow}>
              <Text accessibilityLiveRegion="polite" style={styles.undoText}>
                {t(undoCount === 1 ? "Calculation removed" : `${undoCount} calculations removed`)}
              </Text>
              <Pressable accessibilityRole="button" onPress={onUndo} style={styles.undoButton}>
                <Text style={styles.undoAction}>{t("Undo")}</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function formatHistoryTime(createdAt: number, locale: string): string {
  const date = new Date(createdAt);

  return date.toLocaleString(locale, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const useStyles = defineStyles(({ colors: Colors }) => ({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: Colors.overlay,
  },

  backdrop: {
    ...StyleSheet.absoluteFill,
  },

  sheet: {
    maxHeight: "78%",
    paddingHorizontal: Space.md,
    paddingTop: 10,
    paddingBottom: 18,
    borderTopLeftRadius: Radius.sheet,
    borderTopRightRadius: Radius.sheet,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,

  },

  handle: {
    alignSelf: "center",
    width: 42,
    height: 5,
    borderRadius: Radius.round,
    backgroundColor: Colors.border,
    marginBottom: 14,
  },

  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Space.sm,
    marginBottom: Space.sm,
  },

  title: { fontFamily: Fonts.heading,
    color: Colors.text,
    fontSize: FontSize.title,
    fontWeight: "600",
  },

  subtitle: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: "500",
    marginTop: 2,
  },

  closeButton: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: Space.sm,
    paddingVertical: Space.xs,
    borderRadius: Radius.control,
    backgroundColor: Colors.action,
    borderWidth: 1,
    borderColor: Colors.border,
  },

  closeText: {
    color: Colors.inverseText,
    fontSize: FontSize.label,
    fontWeight: "600",
  },

  emptyBox: {
    paddingVertical: 42,
    alignItems: "center",
  },

  emptyTitle: {
    color: Colors.text,
    fontSize: FontSize.subtitle,
    fontWeight: "600",
  },

  emptyText: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: "500",
    marginTop: 6,
    textAlign: "center",
  },

  list: {
    maxHeight: 430,
    flexShrink: 1,
  },

  listContent: {
    paddingBottom: Space.sm,
  },

  section: {
    gap: 10,
    marginBottom: 18,
  },

  sectionTitle: {
    color: Colors.textSubtle,
    fontSize: FontSize.caption,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.7,
    marginBottom: 2,
  },

  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: Space.sm,
    borderRadius: Radius.large,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },

  cardMain: {
    flex: 1,
    minWidth: 0,
  },

  expression: {
    color: Colors.textMuted,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  result: {
    color: Colors.text,
    fontSize: FontSize.title,
    fontWeight: "600",
    marginTop: 3,
  },

  timestamp: {
    color: Colors.textSubtle,
    fontSize: FontSize.caption,
    fontWeight: "500",
    marginTop: Space.xxs,
  },

  actionsColumn: {
    gap: 7,
    alignItems: "stretch",
  },

  favoriteButton: {
    minHeight: 48,
    justifyContent: "center",
    minWidth: 62,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: Radius.control,
    backgroundColor: Colors.bg,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
  },

  favoriteButtonActive: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primaryMuted,
  },

  favoriteText: {
    color: Colors.textMuted,
    fontSize: FontSize.body,
    fontWeight: "500",
  },

  favoriteTextActive: {
    color: Colors.primary,
  },

  deleteButton: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingVertical: Space.xs,
    borderRadius: Radius.control,
    backgroundColor: Colors.errorSoft,
    borderWidth: 1,
    borderColor: Colors.error,
    alignItems: "center",
  },

  deleteText: {
    color: Colors.error,
    fontSize: FontSize.caption,
    fontWeight: "500",
  },

  clearButton: { minHeight: 48,
    marginTop: Space.xxs,
    paddingVertical: 13,
    borderRadius: Radius.card,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
  },

  clearText: {
    color: Colors.error,
    fontSize: FontSize.label,
    fontWeight: "500",
  },

  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.98 }],
  },
  errorText: { color: Colors.error, fontSize: FontSize.caption, paddingVertical: Space.xs },
  undoRow: { flexDirection: "row", alignItems: "center", backgroundColor: Colors.primarySoft, borderRadius: Radius.control, paddingLeft: Space.sm, marginTop: Space.xs },
  undoText: { color: Colors.text, fontSize: FontSize.caption, flex: 1 },
  undoButton: { minHeight: 48, minWidth: 64, alignItems: "center", justifyContent: "center" },
  undoAction: { color: Colors.primary, fontSize: FontSize.label, fontWeight: "500" },
}));
