import { useCallback, useState } from "react";
import { BackHandler, ScrollView, Text, View } from "react-native";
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
  const { preferences, setAppearance, theme: { colors } } = useAppTheme();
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
      {slot !== null ? <View style={s.group}>
        {toolIds.map(id => <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: favorites[slot] === id }}
          accessibilityLabel={t(tools[id].name)} style={s.option} onPress={() => { setFavorites(assignFavorite(favorites, slot, id)); choose(null); }}>
          <ToolArt id={id} size={46} />
          <Text style={[s.grow, s.subtitle]}>{t(tools[id].name)}</Text>
          {isProTool(id) && beta.restricted && <ProBadge locked={!beta.isPro} />}
          {favorites.includes(id) && <AppIcon name="check" color={colors.primary} />}
        </Pressable>)}
      </View> : <>
        <Text style={s.caption}>{t("Tap a tool to replace it. Use the arrows to change the order.")}</Text>
        <View style={s.group}>{favorites.map((id, i) => {
          const name = t(tools[id].name);
          return <View key={id} style={s.option}>
            <Pressable style={s.choice} accessibilityRole="button" accessibilityLabel={t("Replace {{name}}", { name })} onPress={() => choose(i)}>
              <ToolArt id={id} size={42} />
              <Text style={[s.grow, s.subtitle]}>{name}</Text>
              <AppIcon name="right" color={colors.textMuted} size={16} />
            </Pressable>
            <IconButton icon="up" label={t("Move {{name}} up", { name })} disabled={i === 0} onPress={() => setFavorites(assignFavorite(favorites, i - 1, id))} />
            <IconButton icon="down" label={t("Move {{name}} down", { name })} disabled={i === favorites.length - 1} onPress={() => setFavorites(assignFavorite(favorites, i + 1, id))} />
          </View>;
        })}</View>
        <Text style={s.subtitle}>{t("Favorite layout")}</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel={t("Favorite layout")} style={s.switcher}>
          {([["auto", "Match theme"], ["featured", "Featured"], ["grid", "Grid view"]] as const).map(([id, label]) =>
            <Pressable key={id} accessibilityRole="radio" aria-checked={id === layout} accessibilityState={{ checked: id === layout }}
              onPress={() => setLayout(id)} style={[s.switchItem, s.grow, id === layout && s.active]}>
              <Text style={[s.switchText, id === layout && s.activeText]}>{t(label)}</Text>
            </Pressable>)}
        </View>
        <Pressable accessibilityRole="button" style={s.textButton} onPress={() => { setFavorites(defaultFavorites); setLayout("auto"); }}>
          <Text style={s.link}>{t("Reset favorites")}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={s.done} onPress={() => { setAppearance({ favorites, favoriteLayout: layout }); onClose(); }}>
          <Text style={[s.subtitle, s.activeText]}>{t("Save")}</Text>
        </Pressable>
      </>}
    </ScrollView>
  </SafeAreaView>;
}
