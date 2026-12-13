import React, { useState } from "react";
import { Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { useI18n } from "../../i18n";
import { defineStyles, useAppTheme } from "../../theme";
import { Fonts, FontSize, Layout, Radius, Space } from "../../theme/tokens";
import { SUGGESTION_LIMITS, validateTermSuggestion } from "../../utils/tradeTalk/suggestion";

// Preview only: no transport, clipboard, storage, account or publication is connected.
export function SuggestTermSheet({ onClose, initialTerm = "" }: { onClose: () => void; initialTerm?: string }) {
  const s = useStyles();
  const { t, language } = useI18n();
  const { theme: { colors } } = useAppTheme();
  const copy = (en: string, es: string) => language === "es" ? es : en;
  const [term, setTerm] = useState(initialTerm.slice(0, SUGGESTION_LIMITS.term));
  const [meaning, setMeaning] = useState("");
  const [region, setRegion] = useState("");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [stage, setStage] = useState<"form" | "review" | "sent">("form");
  const [discarding, setDiscarding] = useState(false);
  const [error, setError] = useState("");
  const dirty = !!(term.trim() || meaning.trim() || region.trim());

  function requestClose() {
    Keyboard.dismiss();
    if (stage !== "sent" && dirty) setDiscarding(true);
    else onClose();
  }

  function review() {
    const problem = validateTermSuggestion({ term, meaning, region });
    setError(problem ?? "");
    if (problem) return;
    Keyboard.dismiss();
    setStage("review");
  }

  return <Modal visible transparent animationType="slide" onRequestClose={requestClose}>
    <SafeAreaProvider><SafeAreaView edges={["top", "bottom"]} style={s.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={s.keyboard}>
        <View style={s.sheet}>
          <View accessible={false} style={s.handle} />
          <View style={s.header}>
            <View style={s.grow}>
              <Text style={s.eyebrow}>{copy("TRADE TALK", "DICCIONARIO")}</Text>
              <Text accessibilityRole="header" style={s.heading}>{discarding
                ? copy("Keep your draft?", "¿Conservar el borrador?")
                : stage === "sent" ? copy("Thanks for sharing.", "Gracias por compartir.")
                  : stage === "review" ? copy("One last look.", "Una última revisión.")
                    : copy("Suggest a word", "Sugerir una palabra")}</Text>
            </View>
            {!discarding && <Pressable accessibilityRole="button" accessibilityLabel={copy("Close suggestion", "Cerrar sugerencia")} onPress={requestClose} style={s.close}>
              <Text style={s.link}>×</Text>
            </Pressable>}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={s.content}>
            {discarding ? <>
              <Text style={s.body}>{copy("Your draft is only here. Keep editing, or discard it and return to the dictionary.", "El borrador solo está aquí. Puedes seguir editando o descartarlo para volver al diccionario.")}</Text>
            </> : stage === "sent" ? <>
              <View style={s.successMark}><Text accessible={false} style={s.successIcon}>✓</Text></View>
              <View style={s.reviewCard}>
                <Text style={s.status}>{copy("PENDING REVIEW · PREVIEW", "PENDIENTE DE REVISIÓN · VISTA PREVIA")}</Text>
                <Text style={s.word}>{term.trim()}</Text>
                <Text style={s.definition}>{meaning.trim()}</Text>
              </View>
              <Text accessibilityLiveRegion="polite" style={s.body}>{copy("Nothing was sent. This shows the proposed review step.", "No se envió nada. Así se vería el paso de revisión propuesto.")}</Text>
              <Text style={s.body}>{copy("In the finished app, WirIQ would check the meaning, regional context and wording before adding an accepted suggestion.", "En la app terminada, WirIQ revisaría el significado, el contexto regional y la redacción antes de agregar una sugerencia aceptada.")}</Text>
            </> : stage === "review" ? <>
              <Text style={s.body}>{copy("Here’s what you’re suggesting. Nothing goes into the dictionary without review.", "Esta es tu sugerencia. Nada se agrega al diccionario sin revisión.")}</Text>
              <View style={s.reviewCard}>
                <Text style={s.label}>{copy("WORD OR PHRASE", "PALABRA O FRASE")}</Text>
                <Text selectable style={s.word}>{term.trim()}</Text>
                <Text style={[s.label, s.spaced]}>{copy("WHAT IT MEANS", "QUÉ SIGNIFICA")}</Text>
                <Text selectable style={s.definition}>{meaning.trim()}</Text>
                {!!region.trim() && <>
                  <Text style={[s.label, s.spaced]}>{copy("WHERE IT’S USED", "DÓNDE SE USA")}</Text>
                  <Text selectable style={s.definition}>{region.trim()}</Text>
                </>}
              </View>
              <View style={s.previewNote}><Text style={s.previewText}>{copy("Design preview. This button won’t send anything.", "Vista previa. Este botón no enviará nada.")}</Text></View>
            </> : <>
              <Text style={s.body}>{copy("What does your crew call it? Help the next electrician get it.", "¿Cómo lo llama tu equipo? Ayuda a otro electricista a entenderlo.")}</Text>
              <View style={s.field}>
                <Text style={s.label}>{copy("Word or phrase", "Palabra o frase")}</Text>
                <TextInput accessibilityLabel={copy("Word or phrase", "Palabra o frase")} autoCapitalize="sentences" maxLength={SUGGESTION_LIMITS.term} value={term}
                  onChangeText={value => { setTerm(value); setError(""); }} returnKeyType="done" onSubmitEditing={() => Keyboard.dismiss()}
                  placeholder={copy("What do you call it?", "¿Cómo lo llaman?")} placeholderTextColor={colors.textMuted} style={s.input} />
              </View>
              <View style={s.field}>
                <Text style={s.label}>{copy("What does it mean?", "¿Qué significa?")}</Text>
                <TextInput accessibilityLabel={copy("What does it mean?", "¿Qué significa?")} maxLength={SUGGESTION_LIMITS.meaning} value={meaning}
                  onChangeText={value => { setMeaning(value); setError(""); }} multiline textAlignVertical="top"
                  placeholder={copy("Explain it in your own words.", "Explícalo con tus propias palabras.")} placeholderTextColor={colors.textMuted} style={[s.input, s.meaning]} />
              </View>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: detailsOpen }} onPress={() => setDetailsOpen(value => !value)} style={s.detailsButton}>
                <Text style={s.detailsText}>{copy("Add where it’s used", "Agregar dónde se usa")} <Text style={s.optional}>{copy("(optional)", "(opcional)")}</Text></Text>
                <Text style={s.detailsText}>{detailsOpen ? "−" : "+"}</Text>
              </Pressable>
              {detailsOpen && <View style={s.field}>
                <Text style={s.label}>{copy("Country or region", "País o región")}</Text>
                <TextInput accessibilityLabel={copy("Country or region", "País o región")} maxLength={SUGGESTION_LIMITS.region} value={region} onChangeText={setRegion}
                  returnKeyType="done" onSubmitEditing={() => Keyboard.dismiss()} placeholder={copy("A state, region or country", "Un estado, región o país")}
                  placeholderTextColor={colors.textMuted} style={s.input} />
              </View>}
              <Text style={s.small}>{copy("Use your own words. Leave out private job details.", "Usa tus propias palabras. Omite detalles privados del trabajo.")}</Text>
              {error ? <Text accessibilityRole="alert" style={s.danger}>{t(error)}</Text> : null}
            </>}
          </ScrollView>
          <View style={s.footer}>
            {discarding ? <>
              <Pressable accessibilityRole="button" onPress={() => setDiscarding(false)} style={s.primary}><Text style={s.primaryText}>{copy("Keep editing", "Seguir editando")}</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={onClose} style={s.secondary}><Text style={s.danger}>{copy("Discard draft", "Descartar borrador")}</Text></Pressable>
            </> : stage === "sent" ? <Pressable accessibilityRole="button" onPress={onClose} style={s.primary}><Text style={s.primaryText}>{copy("Back to dictionary", "Volver al diccionario")}</Text></Pressable>
              : stage === "review" ? <>
                <Pressable accessibilityRole="button" onPress={() => setStage("sent")} style={s.primary}><Text style={s.primaryText}>{copy("Send for review — preview", "Enviar a revisión — vista previa")}</Text></Pressable>
                <Pressable accessibilityRole="button" onPress={() => setStage("form")} style={s.secondary}><Text style={s.buttonText}>{copy("Edit suggestion", "Editar sugerencia")}</Text></Pressable>
              </> : <>
                <Pressable accessibilityRole="button" onPress={review} style={s.primary}><Text style={s.primaryText}>{copy("Review suggestion", "Revisar sugerencia")}</Text></Pressable>
                <Text style={s.previewText}>{copy("Preview only · Nothing will be sent", "Solo vista previa · No se enviará nada")}</Text>
              </>}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView></SafeAreaProvider>
  </Modal>;
}

const useStyles = defineStyles(({ colors }) => ({
  safe: { flex: 1, backgroundColor: colors.overlay },
  keyboard: { flex: 1, justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.borderStrong, borderTopLeftRadius: Radius.sheet, borderTopRightRadius: Radius.sheet, width: "100%", maxWidth: Layout.contentWidth, maxHeight: "95%", alignSelf: "center", flexShrink: 1 },
  handle: { height: 4, width: 38, borderRadius: 2, backgroundColor: colors.borderStrong, alignSelf: "center", marginTop: Space.sm },
  header: { flexDirection: "row", gap: Space.sm, alignItems: "center", padding: Space.md, paddingBottom: Space.sm },
  grow: { flex: 1, minWidth: 0 },
  eyebrow: { color: colors.primary, fontSize: FontSize.caption, fontWeight: "600", letterSpacing: 1.2, marginBottom: Space.xxs },
  heading: { fontFamily: Fonts.heading, color: colors.text, fontSize: FontSize.heading, lineHeight: 34 },
  close: { minHeight: 48, minWidth: 48, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2, borderRadius: Radius.round },
  link: { color: colors.text, fontSize: FontSize.heading },
  content: { paddingHorizontal: Space.md, paddingBottom: Space.md, gap: Space.md },
  body: { color: colors.textMuted, fontSize: FontSize.label, lineHeight: 21 },
  field: { gap: Space.xs },
  label: { color: colors.text, fontSize: FontSize.label, fontWeight: "600" },
  input: { backgroundColor: colors.surface, color: colors.text, minHeight: 52, borderRadius: Radius.control, borderWidth: 1, borderColor: colors.borderStrong, padding: Space.sm, fontSize: FontSize.body },
  meaning: { minHeight: 112, maxHeight: 200, lineHeight: 23 },
  detailsButton: { minHeight: 48, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: Space.xs },
  detailsText: { color: colors.primary, fontSize: FontSize.label, fontWeight: "600", flexShrink: 1 },
  optional: { color: colors.textMuted, fontWeight: "400" },
  small: { color: colors.textMuted, fontSize: FontSize.caption, lineHeight: 18 },
  reviewCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: Radius.card, padding: Space.md, gap: Space.xs },
  word: { color: colors.text, fontFamily: Fonts.heading, fontSize: FontSize.heading, lineHeight: 34 },
  definition: { color: colors.text, fontSize: FontSize.body, lineHeight: 24 },
  spaced: { marginTop: Space.sm },
  previewNote: { padding: Space.sm, backgroundColor: colors.primarySoft, borderRadius: Radius.control },
  previewText: { color: colors.textMuted, fontSize: FontSize.caption, lineHeight: 18, textAlign: "center" },
  successMark: { width: 56, height: 56, alignItems: "center", justifyContent: "center", backgroundColor: colors.primarySoft, borderRadius: Radius.round },
  successIcon: { color: colors.primary, fontSize: FontSize.heading },
  status: { color: colors.primary, fontSize: FontSize.caption, fontWeight: "600", letterSpacing: 0.6 },
  footer: { padding: Space.md, gap: Space.xs, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
  primary: { minHeight: 48, paddingHorizontal: Space.sm, paddingVertical: Space.sm, backgroundColor: colors.action, alignItems: "center", justifyContent: "center", borderRadius: Radius.control },
  primaryText: { color: colors.inverseText, fontSize: FontSize.label, fontWeight: "600", textAlign: "center" },
  secondary: { minHeight: 48, paddingHorizontal: Space.sm, paddingVertical: Space.sm, justifyContent: "center", alignItems: "center" },
  buttonText: { color: colors.primary, fontSize: FontSize.label, fontWeight: "600", textAlign: "center" },
  danger: { color: colors.error, fontSize: FontSize.label, lineHeight: 21, textAlign: "center" },
}));
