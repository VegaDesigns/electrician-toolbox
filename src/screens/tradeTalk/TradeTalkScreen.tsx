import { AppIcon } from "../../components/AppIcon";
import { IconButton } from "../../components/IconButton";
import { ToolArt } from "../../components/ToolArt";
import { SuggestTermSheet } from "./SuggestTermSheet";
import { localizeTradeTalkEntry } from "../../utils/tradeTalk/spanish";
import { useI18n } from "../../i18n";
import { ScreenHeader, ScreenTitle } from "../../components/ScreenHeader";
import { returnHome } from "../../utils/navigation";
import { useStoredValue } from "../../hooks/useStoredValue";
import { tradeTalkPreferences } from "../../state/preferenceStores";
import { StorageStatus } from "../../components/StorageStatus";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { BackButton } from "../../components/BackButton";
import { useAppTheme } from "../../theme";
import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { AppState, Keyboard, Modal, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

import {
  CATEGORY_LABELS,
  getDailyTradeTalkEntry,
  getTradeTalkEntry,
  KIND_LABELS,
  searchTradeTalk,
  TRADE_TALK_ENTRIES,
  type TradeTalkCategory,
  type TradeTalkEntry,
  type TradeTalkKind,
} from "../../utils/tradeTalk/dictionary";
import {
  addRecentTradeTalkEntry,
} from "../../utils/storage/tradeTalkPreferences";
import { useStyles } from "./styles";

type CategoryFilter = "all" | "slang" | "favorites" | TradeTalkCategory;

// Deferred for Version 1. Keep the reviewed form for when real intake/review is ready.
const SHOW_WORD_SUGGESTIONS = false;

const FILTERS: { id: CategoryFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "favorites", label: "Favorites" },
  { id: "slang", label: "Slang" },
  { id: "tools", label: "Tools" },
  { id: "materials", label: "Materials" },
  { id: "raceways", label: "Raceways" },
  { id: "boxes", label: "Boxes" },
  { id: "theory", label: "Theory" },
  { id: "jobsite", label: "Jobsite" },
];

function pulse(style: "selection" | "success" | "error" = "selection") {
  if (style === "success") {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  } else if (style === "error") {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  } else {
    Haptics.selectionAsync().catch(() => {});
  }
}

function useDailyEntry() {
  const [entry, setEntry] = useState(() => getDailyTradeTalkEntry());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      setEntry(getDailyTradeTalkEntry(now));
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(refresh, tomorrow.getTime() - now.getTime());
    }
    refresh();
    const listener = AppState.addEventListener("change", state => { if (state === "active") refresh(); });
    return () => { listener.remove(); clearTimeout(timer); };
  }, []);
  return entry;
}

export default function TradeTalkScreen() {
  const styles = useStyles();
  const { t, language } = useI18n();
  const { theme: { colors } } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const scroll = useRef<ScrollView>(null);
  const filters = useRef<ScrollView>(null);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CategoryFilter>("all");
  const [selectedEntry, setSelectedEntry] = useState<TradeTalkEntry | null>(null);
  const stored = useStoredValue(tradeTalkPreferences);
  const { favoriteIds, recentIds } = stored.value;
  const setFavoriteIds = (change: (value: string[]) => string[]) => { void stored.setValue(v => ({ ...v, favoriteIds: change(v.favoriteIds) })); };
  const setRecentIds = (change: (value: string[]) => string[]) => { void stored.setValue(v => ({ ...v, recentIds: change(v.recentIds) })); };
  const [suggesting, setSuggesting] = useState(false);
  const [suggestedTerm, setSuggestedTerm] = useState("");

  const dailyEntry = localizeTradeTalkEntry(useDailyEntry(), language);
  const isSearching = query.trim().length > 0;
  const canSave = stored.ready && !stored.conflict;
  const browseEntries = useMemo(() => {
    const entries = (isSearching ? searchTradeTalk(query) : TRADE_TALK_ENTRIES).filter(entry => {
      if (filter === "favorites") return favoriteIds.includes(entry.id);
      if (filter === "slang") return entry.kind !== "formal";
      return filter === "all" || entry.category === filter;
    });
    if (isSearching) return entries; // Keep the match ranking in both languages.
    return entries.sort((left, right) =>
      localizeTradeTalkEntry(left, language).term.localeCompare(localizeTradeTalkEntry(right, language).term, language));
  }, [filter, favoriteIds, language, isSearching, query]);
  const favoriteEntries = favoriteIds
    .map(getTradeTalkEntry)
    .filter((entry): entry is TradeTalkEntry => !!entry);
  const recentEntries = recentIds
    .map(getTradeTalkEntry)
    .filter((entry): entry is TradeTalkEntry => !!entry)
    .slice(0, 4);

  function changeFilter(next: CategoryFilter) {
    pulse();
    setFilter(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
    if (next === "all") filters.current?.scrollTo({ x: 0, animated: false });
  }

  function changeQuery(text: string) {
    setQuery(text);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }

  function suggestWord(term = "") {
    Keyboard.dismiss();
    setSuggestedTerm(term.trim());
    setSuggesting(true);
  }

  function openEntry(entry: TradeTalkEntry) {
    Keyboard.dismiss();
    pulse();
    setSelectedEntry(getTradeTalkEntry(entry.id) ?? entry);
    if (canSave && recentIds[0] !== entry.id) {
      setRecentIds((current) => addRecentTradeTalkEntry(current, entry.id));
    }
  }

  function toggleFavorite(id: string) {
    if (!canSave) return;
    pulse();
    setFavoriteIds((current) =>
      current.includes(id)
        ? current.filter((candidate) => candidate !== id)
        : [id, ...current],
    );
  }

  const storageStatus = stored.conflict ? (
    <View style={styles.conflict}>
      <Text accessibilityRole="alert" style={styles.conflictMessage}>
        {t("Saved terms changed. Reload to replace local changes, then try again.")}
      </Text>
      <Pressable accessibilityRole="button" style={styles.reloadButton} disabled={stored.loading}
        onPress={() => { void tradeTalkPreferences.reloadLatest(); }}>
        <Text style={styles.reloadLabel}>{t("Reload saved terms")}</Text>
      </Pressable>
    </View>
  ) : <StorageStatus state={stored} onRetry={stored.retry} label={t("Trade Talk favorites")} />;

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <ScreenHeader>
        <BackButton accessibilityLabel={t("Return to toolbox home")}
          onPress={() => {
            pulse();
            returnHome();
          }} />
        <ScreenTitle>{t("Trade Talk")}</ScreenTitle>
      </ScreenHeader>

      {!selectedEntry && storageStatus}
      <TermSearch query={query} onChange={changeQuery} />
      <ScrollView
        ref={scroll}
        bounces={false}
        contentContainerStyle={styles.container}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {SHOW_WORD_SUGGESTIONS && <Pressable accessibilityRole="button" accessibilityLabel={language === "es" ? "Sugerir una palabra" : "Suggest a word"} onPress={() => suggestWord()} style={({ pressed }) => [styles.suggestButton, pressed && styles.pressed]}>
          <Text accessible={false} style={styles.suggestIcon}>＋</Text>
          <View style={styles.suggestCopy}>
            <Text style={styles.suggestText}>{language === "es" ? "¿Cómo lo dice tu equipo?" : "What does your crew call it?"}</Text>
            <Text style={styles.suggestHint}>{language === "es" ? "Sugiere una palabra para revisión" : "Suggest a word for review"}</Text>
          </View>
          <AppIcon name="right" color={colors.textMuted} size={18} />
        </Pressable>}

        {!isSearching && filter === "all" && (
          <>
            <Pressable
              accessibilityHint={t("Opens {{term}}", { term: dailyEntry.term })}
              accessibilityRole="button"
              onPress={() => openEntry(dailyEntry)}
              style={({ pressed }) => [styles.dailyCard, pressed && styles.pressed]}
            >
              <View style={styles.dailyTopRow}>
                <View style={styles.dailyCopy}>
                  <Text style={styles.dailyBadgeText}>{t("SLANG OF THE DAY")}</Text>
                  <Text style={styles.dailyTerm}>{dailyEntry.term}</Text>
                  {dailyEntry.officialName ? <Text style={styles.dailyOfficial}>{dailyEntry.officialName}</Text> : null}
                </View>
                {fontScale < 1.3 && <ToolArt id="trade-talk" size={width < 365 ? 78 : 104} />}
              </View>
              <Text numberOfLines={3} style={styles.dailyDefinition}>{dailyEntry.definition}</Text>
              <View style={styles.dailyAction}>
                <Text style={styles.dailyLink}>{language === "es" ? "Ver significado y uso en la obra" : "Meaning + how it’s used"}</Text>
                <AppIcon name="right" size={18} color={colors.primary} />
              </View>
            </Pressable>

            {favoriteEntries.length ? (
              <EntrySection entries={favoriteEntries} eyebrow={t("YOUR TOOLBELT")} onOpen={openEntry} title={t("Favorites")} favoriteIds={favoriteIds} />
            ) : null}

            {recentEntries.length ? (
              <EntrySection entries={recentEntries} eyebrow={t("PICK UP WHERE YOU LEFT OFF")} onOpen={openEntry} title={t("Recent")} favoriteIds={favoriteIds} />
            ) : null}
          </>
        )}
        <View style={styles.sectionRow}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>
            {isSearching ? t("Best matches") : (language === "es" ? "Explora el diccionario" : "Explore the dictionary")}
          </Text>
          <Text accessibilityLiveRegion="polite" style={styles.resultCount}>
            {isSearching ? t("{{count}} FOUND", { count: browseEntries.length })
              : browseEntries.length === 1 ? t("1 TERM") : t("{{count}} TERMS", { count: browseEntries.length })}
          </Text>
        </View>
        <ScrollView
          ref={filters}
          contentContainerStyle={styles.filterRow}
          horizontal
          keyboardShouldPersistTaps="handled"
          showsHorizontalScrollIndicator={false}
        >
          {FILTERS.map(option => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: filter === option.id }}
              aria-pressed={filter === option.id}
              key={option.id}
              onPress={() => changeFilter(option.id)}
              style={({ pressed }) => [
                styles.filterChip,
                filter === option.id && styles.filterChipSelected,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.filterChipText, filter === option.id && styles.filterChipTextSelected]}>{t(option.label)}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <EntryList entries={browseEntries} favoriteIds={favoriteIds} onOpen={openEntry} />
        {!browseEntries.length && isSearching && (
          <View style={styles.emptyCard}>
            <View style={styles.emptyTopRow}>
              <Text style={styles.emptyIcon}>“ ”</Text>
              <View style={styles.emptyCopy}>
                <Text style={styles.emptyTitle}>{filter === "all" ? t("Your crew may have invented that one.") : t("No matches in this filter")}</Text>
                <Text style={styles.emptyHint}>{t("Try the proper name, another spelling, or one word from the phrase.")}</Text>
              </View>
            </View>
            {filter !== "all" && (
              <Pressable accessibilityRole="button" onPress={() => changeFilter("all")} style={styles.emptySuggestButton}>
                <Text style={styles.emptySuggestText}>{t("Search all terms")}</Text>
              </Pressable>
            )}
            {SHOW_WORD_SUGGESTIONS && <Pressable accessibilityRole="button" onPress={() => suggestWord(query)} style={styles.emptySuggestButton}>
              <Text style={styles.emptySuggestText}>{language === "es" ? "Sugerir esta palabra" : "Suggest this word"}</Text>
            </Pressable>}
          </View>
        )}
        {!isSearching && (
          <>
            {filter === "favorites" && !browseEntries.length && canSave &&
              <Text style={styles.emptyHint}>{t("Open a term and tap the star to save it here.")}</Text>}
            <View style={styles.communityNote}>
              <Text style={styles.communityIcon}>“ ”</Text>
              <View style={styles.communityCopy}>
                <Text style={styles.communityTitle}>{t("Every crew speaks a little differently.")}</Text>
                <Text style={styles.communityText}>{language === "es" ? "La jerga cambia según el lugar y el equipo. Usa el nombre formal cuando la precisión importe." : "Slang changes by crew and region. Use the proper name when precision matters."}</Text>
              </View>
            </View>
            {language === "es" ? <Text style={styles.languageNote}>{t("English slang names are kept as heard on U.S. jobsites. Spanish descriptions use standard terms; your crew may use others.")}</Text> : null}
          </>
        )}
      </ScrollView>

      <EntrySheet
        entry={selectedEntry}
        favorite={selectedEntry ? favoriteIds.includes(selectedEntry.id) : false}
        canSave={canSave}
        status={!stored.ready || stored.error ? storageStatus : null}
        onClose={() => setSelectedEntry(null)}
        onToggleFavorite={() => selectedEntry && toggleFavorite(selectedEntry.id)}
      />
      {SHOW_WORD_SUGGESTIONS && suggesting ? <SuggestTermSheet initialTerm={suggestedTerm} onClose={() => setSuggesting(false)} /> : null}
    </SafeAreaView>
  );
}

function TermSearch({ query, onChange }: { query: string; onChange: (text: string) => void }) {
  const styles = useStyles();
  const { t } = useI18n();
  const { theme: { colors } } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.searchBar}>
      <View style={[styles.searchWrap, focused && styles.searchFocused]}>
        <AppIcon name="search" color={focused ? colors.primary : colors.textMuted} size={21} />
        <TextInput
          accessibilityLabel={t("Search electrical terms and slang")}
          autoCapitalize="none"
          autoCorrect={false}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChangeText={onChange}
          onSubmitEditing={() => Keyboard.dismiss()}
          placeholder={width < 480 || fontScale > 1.15 ? t("Try “1900 box”") : t("Try “battleship” or “1900 box”")}
          placeholderTextColor={colors.textMuted}
          returnKeyType="search"
          style={styles.searchInput}
          value={query}
        />
        {!!query && <IconButton icon="close" label="Clear search" onPress={() => { pulse(); onChange(""); }} />}
      </View>
    </View>
  );
}

type EntryListProps = {
  entries: TradeTalkEntry[];
  favoriteIds: string[];
  onOpen: (entry: TradeTalkEntry) => void;
};

function EntrySection({ eyebrow, title, ...list }: EntryListProps & { eyebrow: string; title: string }) {
  const styles = useStyles();

  return (
    <View style={styles.savedSection}>
      <Text style={styles.sectionEyebrow}>{eyebrow}</Text>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      <EntryList {...list} />
    </View>
  );
}

function EntryList({ entries, favoriteIds, onOpen }: EntryListProps) {
  const styles = useStyles();
  if (!entries.length) return null;
  return (
    <View style={styles.entryList}>
      {entries.map((entry, index) => (
        <EntryRow entry={entry} first={index === 0} favorite={favoriteIds.includes(entry.id)} key={entry.id} onPress={() => onOpen(entry)} />
      ))}
    </View>
  );
}

function FavoriteIcon({ filled, size }: { filled: boolean; size: number }) {
  const { theme: { colors } } = useAppTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false} aria-hidden>
      <Path d="M12 2.8 15 9l6.9 1-5 4.8 1.2 6.8-6.1-3.2-6.1 3.2 1.2-6.8L2.1 10 9 9Z"
        stroke={colors.primary} strokeWidth={1.65} strokeLinejoin="round" fill={filled ? colors.primary : "none"} />
    </Svg>
  );
}

function EntryRow({ entry, favorite, onPress, first }: { entry: TradeTalkEntry; favorite: boolean; onPress: () => void; first: boolean }) {
  const styles = useStyles();
  const { t, language } = useI18n();
  const { theme: { colors } } = useAppTheme();
  const display = localizeTradeTalkEntry(entry, language);

  return (
    <Pressable
      testID={`trade-entry-${entry.id}`}
      accessibilityLabel={favorite ? t("{{term}}, favorite", { term: display.term }) : display.term}
      accessibilityHint={t("Opens the definition for {{term}}", { term: display.term })}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.entryRow, !first && styles.entryRule, pressed && styles.pressed]}
    >
      <View style={styles.entryCopy}>
        <View style={styles.entryTitleRow}>
          <Text style={styles.entryTerm}>{display.term}</Text>
          {favorite && <FavoriteIcon filled size={15} />}
        </View>
        <Text numberOfLines={1} style={styles.entryOfficial}>{display.officialName ?? display.definition}</Text>
        <View style={styles.entryMeta}><KindBadge kind={entry.kind} /><Text style={styles.entryCategory}>{t(CATEGORY_LABELS[entry.category])}</Text></View>
      </View>
      <AppIcon name="right" size={16} color={colors.textMuted} />
    </Pressable>
  );
}

function KindBadge({ kind }: { kind: TradeTalkKind }) {
  const styles = useStyles();
  const { language } = useI18n();

  const labels: Record<TradeTalkKind, string> = language === "es" ? { formal: "Término", slang: "Jerga", brand: "Marca", regional: "Regional" } : { formal: "Term", slang: "Slang", brand: "Brand name", regional: "Regional" };
  return (
    <Text style={styles.kindBadgeText}>{labels[kind]}</Text>
  );
}

function EntrySheet({ entry, favorite, canSave, status, onClose, onToggleFavorite }: {
  entry: TradeTalkEntry | null;
  favorite: boolean;
  canSave: boolean;
  status: React.ReactNode;
  onClose: () => void;
  onToggleFavorite: () => void;
}) {
  const styles = useStyles();
  const { t, language } = useI18n();
  const display = entry ? localizeTradeTalkEntry(entry, language) : null;

  return (
    <Modal accessibilityLabel={display?.term} animationType="slide" onRequestClose={onClose} transparent visible={entry !== null}>
      <SafeAreaProvider>
        <SafeAreaView edges={["top", "bottom"]} style={styles.modalSafe}>
          <View aria-hidden style={styles.modalScrim} onStartShouldSetResponder={() => true} onResponderRelease={onClose} />
          <View accessibilityViewIsModal style={styles.sheet}>
            <View style={styles.sheetHandle} />
            {entry && display ? (
              <>
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetEyebrow}>{t(KIND_LABELS[entry.kind]).toLocaleUpperCase(language)}</Text>
                  <Pressable
                    accessibilityLabel={favorite ? t("Remove from favorites") : t("Add to favorites")}
                    accessibilityRole="button"
                    accessibilityState={{ selected: favorite, disabled: !canSave }}
                    aria-pressed={favorite}
                    disabled={!canSave}
                    onPress={onToggleFavorite}
                    style={[styles.sheetFavorite, favorite && styles.sheetFavoriteSelected, !canSave && styles.disabled]}
                  ><FavoriteIcon filled={favorite} size={23} /></Pressable>
                  <Pressable accessibilityRole="button" onPress={onClose} style={styles.doneButton}>
                    <Text style={styles.doneButtonText}>{t("Done")}</Text>
                  </Pressable>
                </View>
                <ScrollView key={entry.id} contentContainerStyle={styles.sheetContent} showsVerticalScrollIndicator={false}>
                  {status}
                  <Text accessibilityRole="header" style={styles.sheetTitle}>{display.term}</Text>
                  {display.officialName ? (
                    <View style={styles.officialCard}>
                      <Text style={styles.officialLabel}>{t("PROPER NAME")}</Text>
                      <Text style={styles.officialValue}>{display.officialName}</Text>
                    </View>
                  ) : null}

                  {language === "es" && display.term !== entry.term ? <DetailBlock label={t("ENGLISH NAME")} text={entry.term} /> : null}
                  <DetailBlock label={t("What it means")} text={display.definition} />
                  <DetailBlock label={t("On the job")} text={display.fieldUse} />

                  {entry.aliases.length ? (
                    <View style={styles.detailBlock}>
                      <Text style={styles.detailLabel}>{t("YOU MAY ALSO HEAR")}</Text>
                      <View style={styles.aliasWrap}>
                        {entry.aliases.map((alias) => <View style={styles.aliasChip} key={alias}><Text style={styles.aliasText}>{alias}</Text></View>)}
                      </View>
                    </View>
                  ) : null}

                  {entry.region ? (
                    <View style={styles.regionNote}>
                      <Text style={styles.regionIcon}>⌖</Text>
                      <View style={styles.noteCopy}>
                        <Text style={styles.noteTitle}>{t("REGIONAL LANGUAGE")}</Text>
                        <Text style={styles.noteText}>{t("{{region}}. Ask what your crew means when context is unclear.", { region: display.region ?? "" })}</Text>
                      </View>
                    </View>
                  ) : null}

                  {entry.safetyNote ? (
                    <View style={styles.safetyNote}>
                      <Text style={styles.safetyIcon}>!</Text>
                      <View style={styles.noteCopy}>
                        <Text style={styles.safetyTitle}>{t("FIELD SAFETY")}</Text>
                        <Text style={styles.noteText}>{display.safetyNote}</Text>
                      </View>
                    </View>
                  ) : null}

                  <Text style={styles.languageNote}>{t("Trade names vary by company, region, generation, and local practice. Use the proper name when ordering material or when precision matters.")}</Text>
                </ScrollView>
              </>
            ) : null}
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

function DetailBlock({ label, text }: { label: string; text: string }) {
  const styles = useStyles();
  const { t, language } = useI18n();

  return (
    <View style={styles.detailBlock}>
      <Text style={styles.detailLabel}>{t(label).toLocaleUpperCase(language)}</Text>
      <Text style={styles.detailText}>{text}</Text>
    </View>
  );
}
