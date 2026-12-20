import { useCallback, useState } from "react";
import { BackHandler, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppIcon } from "../../components/AppIcon";
import { IconButton } from "../../components/IconButton";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { ProBadge } from "../../components/ProBadge";
import { ToolArt } from "../../components/ToolArt";
import { useI18n } from "../../i18n";
import { useBetaAccess } from "../../beta";
import { useAppTheme } from "../../theme";
import { assignFavorite, defaultFavorites, isProTool, toolIds, tools } from "../../toolbox";
import { useStyles } from "./styles";

export function FavoriteEditor({ onClose }: { onClose: () => void }) {
  const s = useStyles();
  const { t } = useI18n();
  const beta = useBetaAccess();
  const { width, fontScale } = useWindowDimensions();
  const showArtwork = width >= 365 && fontScale <= 1.22;
  const { preferences, setAppearance, theme: { colors } } = useAppTheme();
  const [editedFrom] = useState(preferences);
  const [favorites, setFavorites] = useState(preferences.favorites ?? defaultFavorites);
  const [layout, setLayout] = useState(preferences.favoriteLayout ?? "auto");
  const [slot, choose] = useState<number | null>(null);
  const cancel = useCallback(() => slot === null ? onClose() : choose(null), [slot, onClose]);
  useFocusEffect(useCallback(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => { cancel(); return true; });
    return () => listener.remove();
  }, [cancel]));
  return <SafeAreaView style={s.safe}>
    <ScrollView key={slot ?? "order"} contentContainerStyle={[s.wrap, s.library, { paddingTop: 10 }]}>
      <View style={s.titleBar}>
        <Text accessibilityRole="header" style={s.title}>{t(slot === null ? "Edit favorites" : "Choose a tool")}</Text>
        <IconButton icon="close" label="Cancel" onPress={cancel} />
      </View>
      {slot !== null ? <>
        <Text style={s.caption}>{t("Choose a tool to replace {{name}}. Choosing another favorite swaps their positions.", { name: t(tools[favorites[slot]].name) })}</Text>
        <View style={s.group}>
          {toolIds.map(id => {
            const selected = favorites[slot] === id;
            const pro = isProTool(id) && beta.restricted;
            const name = t(tools[id].name);
            return <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected }} aria-pressed={selected}
              accessibilityLabel={name + (pro ? ", PRO" : "")} style={s.option} onPress={() => { setFavorites(assignFavorite(favorites, slot, id)); choose(null); }}>
              <ToolArt id={id} size={46} />
              <Text style={[s.grow, s.subtitle]}>{name}</Text>
              {pro && <ProBadge locked={!beta.isPro} />}
              {selected && <AppIcon name="check" color={colors.primary} />}
            </Pressable>;
          })}
        </View>
      </> : <>
        <Text style={s.caption}>{t("Tap a tool to replace it. Use the arrows to change the order.")}</Text>
        <View style={s.group}>{favorites.map((id, i) => {
          const name = t(tools[id].name);
          return <View key={id} style={[s.option, s.favoriteRow]}>
            <Pressable style={s.choice} accessibilityRole="button" accessibilityLabel={t("Replace {{name}}", { name })} onPress={() => choose(i)}>
              {showArtwork && <ToolArt id={id} size={42} />}
              <Text style={[s.favoriteName, s.subtitle]}>{name}</Text>
              <AppIcon name="right" color={colors.textMuted} size={16} />
            </Pressable>
            <View style={s.arrows}>
              <IconButton icon="up" label={t("Move {{name}} up", { name })} disabled={i === 0} onPress={() => setFavorites(assignFavorite(favorites, i - 1, id))} />
              <IconButton icon="down" label={t("Move {{name}} down", { name })} disabled={i === favorites.length - 1} onPress={() => setFavorites(assignFavorite(favorites, i + 1, id))} />
            </View>
          </View>;
        })}</View>
        <Text style={s.subtitle}>{t("Favorite layout")}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={t("Favorite layout")} style={[s.switcher, s.layoutSwitcher]}>
          {([["auto", "Match theme"], ["featured", "Featured"], ["grid", "Grid view"]] as const).map(([id, label]) =>
            <Pressable key={id} accessibilityRole="radio" aria-checked={id === layout} accessibilityState={{ checked: id === layout }}
              onPress={() => setLayout(id)} style={[s.switchItem, id === layout && s.active]}>
              <Text style={[s.switchText, id === layout && s.activeText]}>{t(label)}</Text>
            </Pressable>)}
        </View>
        <Pressable accessibilityRole="button" style={s.textButton} onPress={() => { setFavorites(defaultFavorites); setLayout("auto"); }}>
          <Text style={s.link}>{t("Reset favorites")}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={s.done} onPress={() => { setAppearance({ favorites, favoriteLayout: layout }, editedFrom); onClose(); }}>
          <Text style={[s.subtitle, s.activeText]}>{t("Save")}</Text>
        </Pressable>
      </>}
    </ScrollView>
  </SafeAreaView>;
}
