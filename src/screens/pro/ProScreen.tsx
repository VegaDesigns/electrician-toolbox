import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { Linking, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BackButton } from "../../components/BackButton";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { ScreenHeader, ScreenTitle } from "../../components/ScreenHeader";
import { useI18n } from "../../i18n";
import { defineStyles, Fonts, FontSize, Layout, Radius, Space } from "../../theme";
import { usePurchases } from "../../components/PurchasesProvider";
import { getReleaseLinks } from "../../config/release";
import type { StoreAction, StoreOutcome } from "../../utils/purchases/storeSession";
import type { ProPlansResult } from "../../utils/purchases/plans";
import { loadProPlans } from "../../utils/purchases/plansRevenueCat";
import { getBetaProNavigation, useBetaAccess } from "../../beta";
import { benderPreferences } from "../../state/preferenceStores";

// Explicit examples for the field test and unsupported previews, never a fallback for native errors.
const previewPlans = [
  { id: "monthly", priceString: "$5.99", currencyCode: "USD" },
  { id: "annual", priceString: "$49.99", currencyCode: "USD" },
] as const;
type PlanId = "monthly" | "annual";
type State = ProPlansResult | { status: "loading" };

function restrictionCopy(destination: string, spanish: boolean) {
  const pick = (en: string, es: string) => spanish ? es : en;
  if (destination === "/wire-guide") return {
    title: pick("Wire Guide is part of Pro", "La Guía de cables está en Pro"),
    body: pick("Check ampacity with temperature and conductor-grouping adjustments.", "Consulta la ampacidad con ajustes por temperatura y agrupación de conductores."),
    free: pick("Your Free tools remain available.", "Tus herramientas gratis siguen disponibles."),
    cancel: pick("Back to my tools", "Volver a mis herramientas"),
  };
  if (destination === "/box-fill") return {
    title: pick("Box Fill is part of Pro", "El llenado de cajas está en Pro"),
    body: pick("Compare the capacity of a box with the volume its contents require.", "Compara la capacidad de una caja con el volumen que requiere su contenido."),
    free: pick("Your Free tools remain available.", "Tus herramientas gratis siguen disponibles."),
    cancel: pick("Back to my tools", "Volver a mis herramientas"),
  };
  if (destination === "/conduit-fill") return {
    title: pick("Fill Guide is part of Pro", "La Guía de llenado está en Pro"),
    body: pick("Check conductor space in a raceway, with Box Fill included too.", "Consulta el espacio de los conductores en un conducto; también se incluye el llenado de cajas."),
    free: pick("Your Free tools remain available.", "Tus herramientas gratis siguen disponibles."),
    cancel: pick("Back to my tools", "Volver a mis herramientas"),
  };
  if (destination === "/workpad") return {
    title: pick("Pin more calculations", "Guarda más cálculos fijados"),
    body: pick("Free includes up to 3 pins. Pro gives you room for more.", "Gratis incluye hasta 3 cálculos fijados. Pro te permite fijar más."),
    free: pick("Unpin one to save another. Your calculations stay available.", "Desmarca uno para fijar otro. Tus cálculos siguen disponibles."),
    cancel: pick("Back to Workpad", "Volver a Workpad"),
  };
  if (destination === "/job-board") return {
    title: pick("Keep more jobs active", "Mantén más trabajos activos"),
    body: pick("Free includes one active list. Pro lets you work across multiple jobs.", "Gratis incluye una lista activa. Pro te permite trabajar con varios trabajos a la vez."),
    free: pick("Complete a list to start another. Existing lists stay available.", "Completa una lista para iniciar otra. Las listas existentes siguen disponibles."),
    cancel: pick("Back to my lists", "Volver a mis listas"),
  };
  if (destination === "/bending") return {
    title: pick("More bends with Pro", "Más dobleces con Pro"),
    body: pick("Add rolling offsets, saddles, back-to-back 90s and box offsets.", "Añade desplazamientos compuestos, silletas, dos 90° enfrentados y desplazamientos para caja."),
    free: pick("Stub-ups and standard offsets stay Free. Advanced drafts stay saved and reopen with Pro.", "Los dobleces de 90° simples y los desplazamientos estándar siguen gratis. Los borradores avanzados se conservan y se abren con Pro."),
    cancel: pick("Back to Bending", "Volver a Doblado"),
  };
  if (destination === "/panel-colors") return {
    title: pick("Save a custom panel preset", "Guarda un ajuste de panel personalizado"),
    body: pick("Pro lets you save new panel colors for each job.", "Con Pro puedes guardar nuevos colores de panel para cada trabajo."),
    free: pick("All three built-in systems and edits to saved presets are free.", "Los tres sistemas incluidos y la edición de ajustes guardados son gratis."),
    cancel: pick("Back to Panel Colors", "Volver a Colores de panel"),
  };
  if (destination.endsWith("/quiz")) return {
    title: pick("Keep practicing with Pro", "Sigue practicando con Pro"),
    body: pick("Free includes one quiz set a day. Pro lets you start as many as you like.", "Gratis incluye un cuestionario al día. Pro te permite iniciar todos los que quieras."),
    free: pick("Lessons and your saved quiz reviews stay available.", "Las lecciones y las respuestas guardadas siguen disponibles."),
    cancel: pick("Back to my lesson", "Volver a mi lección"),
  };
  return {
    title: pick("Keep every job moving", "Avanza en cada trabajo"),
    body: pick("Track multiple jobs, save more calculations and check fill or ampacity from your toolbox.", "Organiza varios trabajos, guarda más cálculos y consulta el llenado o la ampacidad desde tus herramientas."),
    free: pick("You keep your saved work. Advanced bend drafts require Pro to reopen.", "Conservas tu trabajo guardado. Necesitas Pro para abrir los borradores de dobleces avanzados."),
    cancel: pick("Keep using Free", "Seguir con Gratis"),
  };
}

export default function ProScreen() {
  const { t, locale, language } = useI18n();
  const beta = useBetaAccess();
  const { returnTo, from } = useLocalSearchParams<{ returnTo?: string; from?: string }>();
  const navigation = getBetaProNavigation(returnTo, from);
  const cancelTo = navigation.cancelTo;
  const copy = (en: string, es: string) => language === "es" ? es : en;
  const context = restrictionCopy(navigation.returnTo, language === "es");
  const s = useStyles();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<PlanId | null>(null);
  const subscription = usePurchases();
  const [outcome, setOutcome] = useState<StoreOutcome | "link" | null>(null);
  const links = getReleaseLinks();
  const busy = subscription.operation !== null;
  const active = beta.isPro;
  const statusPreview = subscription.phase === "preview" || state.status === "preview";

  useEffect(() => {
    if (beta.enabled) return;
    let active = true;
    void loadProPlans().then(
      result => { if (active) setState(result); },
      () => { if (active) setState({ status: "unavailable" }); },
    );
    return () => { active = false; };
  }, [attempt, beta.enabled]);

  const plans = beta.enabled ? previewPlans : state.status === "ready" ? state.plans : state.status === "preview" ? previewPlans : [];
  const preview = beta.enabled || state.status === "preview";
  const record = subscription.lastConfirmed;
  const historicalRecord = record !== null && subscription.phase !== "confirmed";
  const recordDate = record ? new Date(record.asOf).toLocaleString(locale, {
    year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  }) : "";
  const leaving = useRef(false);
  function closeOffer() {
    if (busy || leaving.current) return;
    leaving.current = true;
    router.dismissTo(cancelTo as Href);
  }
  const openRequestedTool = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    if (navigation.returnTo === "/bending") {
      const bend = beta.takeRequestedBend(navigation.returnTo);
      if (bend) void benderPreferences.setValue(current => ({ ...current, bend }));
    }
    router.dismissTo(navigation.returnTo as Href);
  }, [beta, navigation.returnTo]);
  // Wait for the provider to confirm Pro before changing any bend selection.
  useEffect(() => {
    if (navigation.returnTo === "/bending" && outcome === "active" && beta.ready && active) openRequestedTool();
  }, [active, beta.ready, navigation.returnTo, outcome, openRequestedTool]);
  const displayed = state.status === "ready" ? state.plans.find(plan => plan.id === selected) : undefined;
  const canBuy = !busy && beta.ready && selected !== null && (beta.enabled ||
    (!!displayed && subscription.checkoutEnabled && !subscription.checking &&
      subscription.phase === "confirmed" && record?.ownership === "free"));
  const transactionLabel = subscription.operation === "restore" ? copy("Restoring purchases…", "Restaurando compras…")
    : subscription.operation === "manage" ? copy("Opening subscriptions…", "Abriendo suscripciones…")
    : subscription.operation === "purchase" ? copy("Waiting for Apple…", "Esperando a Apple…") : "";
  const actionLabel = active ? copy("Continue", "Continuar")
    : beta.enabled ? copy("Try Pro - no charge", "Probar Pro - sin cobro")
    : !subscription.checkoutEnabled || preview ? t("Purchases not available yet")
    : displayed ? copy("Subscribe for ", "Suscríbete por ") + displayed.priceString + " " + t(displayed.id === "monthly" ? "per month" : "per year")
    : copy("Select a plan", "Elige un plan");
  function retryPlans() {
    setSelected(null);
    setState({ status: "loading" });
    setAttempt(value => value + 1);
  }
  async function perform(action: StoreAction) {
    setOutcome(null);
    const result = await subscription.run(action);
    if (result === "busy") return;
    if (result === "changed") retryPlans();
    setOutcome(result);
  }
  function primaryAction() {
    if (busy) return;
    if (active) { openRequestedTool(); return; }
    if (!canBuy) return;
    if (beta.enabled) {
      beta.setMode("pro");
      if (navigation.returnTo === "/bending") setOutcome("active");
      else openRequestedTool();
    }
    else if (displayed) void perform({ kind: "purchase", plan: displayed });
  }
  function openPolicy(url: string) {
    void Linking.openURL(url).catch(() => setOutcome("link"));
  }
  const message = outcome === "cancelled" ? copy("Cancelled. No changes made.", "Cancelado. No se hicieron cambios.")
    : outcome === "pending" ? copy("Apple is waiting for approval. Check your subscription again later.", "Apple espera la aprobación. Vuelve a consultar tu suscripción más tarde.")
    : outcome === "changed" ? copy("The offer changed. Review the new prices before choosing a plan.", "La oferta cambió. Revisa los precios antes de elegir un plan.")
    : outcome === "unconfirmed" ? copy("We couldn't verify access. Check your subscription before trying again.", "No pudimos verificar tu acceso. Revisa tu suscripción antes de volver a intentarlo.")
    : outcome === "failed" ? copy("Apple couldn't complete this request. Please try again.", "Apple no pudo completar la solicitud. Inténtalo de nuevo.")
    : outcome === "link" ? copy("Could not open the link. Check your connection.", "No se pudo abrir el enlace. Revisa tu conexión.")
    : outcome === "inactive" && !active ? copy("No active WirIQ Pro subscription was found.", "No se encontró una suscripción activa a WirIQ Pro.")
    : outcome === "disabled" ? copy("Purchases are unavailable.", "Las compras no están disponibles.") : "";

  return <SafeAreaView style={s.safe} edges={["top", "bottom"]}>
    <ScreenHeader>
      <BackButton disabled={busy} accessibilityLabel={t(cancelTo === "/settings" ? "Back to settings" : "Back to previous screen")} onPress={closeOffer} />
      <ScreenTitle>WirIQ Pro</ScreenTitle>
    </ScreenHeader>
    <ScrollView style={s.scroll} contentContainerStyle={s.content}>
      {beta.enabled ? <Text style={s.previewLabel}>{copy("Field test · No real purchases", "Prueba de campo · Sin compras reales")}</Text> : null}
      <View style={s.intro}>
        <View style={s.proBadge}><Text style={s.proBadgeLabel}>{copy("INCLUDED IN PRO", "INCLUIDO EN PRO")}</Text></View>
        <Text accessibilityRole="header" style={s.title}>{active ? copy("Your Pro tools are ready", "Tus herramientas Pro están listas") : context.title}</Text>
        {!active ? <>
          <Text style={s.body}>{context.body}</Text>
          <Text style={s.freeNote}>{context.free}</Text>
        </> : null}
      </View>
      {!beta.enabled ? <View style={s.subscription}>
        <Text accessibilityRole="header" style={s.sectionTitle}>{t("Subscription status")}</Text>
        <View accessibilityLiveRegion="polite" style={s.plans}>
          {subscription.checking ? <Text style={s.body}>{t("Checking subscription…")}</Text> : null}
          {statusPreview ? <Text style={s.caption}>{copy("Subscription checks require the installed iPhone app.", "Usa la app instalada en el iPhone para consultar tu suscripción.")}</Text> : null}
          {subscription.ready && !subscription.checking && subscription.phase === "unconfirmed" ? <>
            <Text style={s.noticeTitle}>{t("Unable to confirm now")}</Text>
            <Text style={s.caption}>{copy("Free tools still work. Your data stays saved while we verify Pro access.", "Puedes usar las herramientas gratis. Tus datos se conservan mientras verificamos el acceso a Pro.")}</Text>
          </> : null}
          {record ? <View style={s.record}>
            <Text style={s.noticeTitle}>{historicalRecord
              ? t(record.ownership === "pro" ? "Previous record: Pro" : "Previous record: no active Pro")
              : active ? copy("Pro is active", "Pro está activo") : record.ownership === "pro"
                ? copy("Restore your test purchase for this session.", "Restaura tu compra de prueba para esta sesión.")
                : t("No active Pro record")}</Text>
            <Text style={s.caption}>{t("Information as of {{date}}", { date: recordDate })}</Text>
            {record.environment === "apple-test" ? <Text style={s.caption}>{t("Apple test record")}</Text> : null}
          </View> : null}
        </View>
        {!statusPreview && Platform.OS === "ios" ? <>
          <Pressable accessibilityRole="button" disabled={busy || subscription.checking}
            onPress={() => { setOutcome(null); void subscription.refresh(); }} style={s.retry}>
            <Text style={s.secondaryLabel}>{t("Retry subscription check")}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void perform({ kind: "restore" })} style={s.retry}>
            <Text style={s.secondaryLabel}>{copy("Restore Purchases", "Restaurar compras")}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void perform({ kind: "manage" })} style={s.retry}>
            <Text style={s.secondaryLabel}>{copy("Manage subscription", "Administrar suscripción")}</Text>
          </Pressable>
        </> : null}
      </View> : null}
      {!active ? <View style={s.plans}>
        <View style={s.planHeading}>
          <Text accessibilityRole="header" style={s.sectionTitle}>{copy("Choose your plan", "Elige tu plan")}</Text>
          {preview ? <Text style={s.caption}>{copy("Example prices · USD", "Precios de ejemplo · USD")}</Text> : null}
        </View>
        {!beta.enabled && state.status === "loading" ? <Text accessibilityLiveRegion="polite" style={s.body}>{t("Loading plans…")}</Text> : null}
        {!beta.enabled && state.status === "unavailable" ? <View accessibilityRole="alert" style={s.unavailable}>
          <Text style={s.sectionTitle}>{t("Plans are unavailable right now")}</Text>
          <Text style={s.body}>{t("We couldn't load both Apple plans. Try again when you have a connection. You can keep using your tools.")}</Text>
          <Pressable accessibilityRole="button" onPress={retryPlans} style={s.retry}><Text style={s.secondaryLabel}>{t("Try again")}</Text></Pressable>
        </View> : null}
        {plans.length ? <View accessibilityRole="radiogroup" accessibilityLabel={t("Billing option")} style={s.plans}>
          {plans.map((option, index) => {
            const monthly = option.id === "monthly";
            const name = t(monthly ? "Monthly" : "Annual");
            const period = t(monthly ? "per month" : "per year");
            const note = t(monthly ? "Billed monthly" : "Billed once per year");
            const checked = selected === option.id;
            const tabIndex: 0 | -1 = checked || (selected === null && index === 0) ? 0 : -1;
            const keyboardProps = Platform.OS === "web" ? {
              tabIndex,
              onKeyDown(event: KeyboardEvent<HTMLElement>) {
                if (event.key === " " || event.key === "Spacebar") {
                  event.preventDefault();
                  setSelected(option.id);
                  return;
                }
                const direction = ["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : 0;
                if (!direction && event.key !== "Home" && event.key !== "End") return;
                event.preventDefault();
                const next = event.key === "Home" ? 0 : event.key === "End" ? plans.length - 1 : (index + direction + plans.length) % plans.length;
                setSelected(plans[next].id);
                event.currentTarget.closest('[role="radiogroup"]')?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
              },
            } : {};
            return <Pressable key={option.id} accessibilityRole="radio" disabled={busy} accessibilityState={{ checked, disabled: busy }} aria-checked={checked}
              {...keyboardProps}
              accessibilityLabel={`${name}, ${option.priceString} ${period}, ${note}${preview ? `, ${t("Example price")}` : ""}`}
              onPress={() => setSelected(option.id)} style={[s.plan, checked && s.selected]}>
              <View style={[s.radio, checked && s.radioSelected]} aria-hidden>{checked ? <View style={s.radioDot} /> : null}</View>
              <View style={s.planCopy}><Text style={s.planName}>{name}</Text><Text style={s.caption}>{note}</Text></View>
              <View style={s.priceCopy}><Text style={s.price}>{option.priceString}</Text><Text style={s.caption}>{period}</Text></View>
            </Pressable>;
          })}
          <Text style={s.caption}>{copy("The same Pro access with either plan.", "El mismo acceso Pro con cualquiera de los planes.")}</Text>
          {!preview ? <Text style={s.caption}>{t("Apple prices · {{currency}}", { currency: plans[0].currencyCode })}</Text> : null}
        </View> : null}
      </View> : null}
      {!beta.enabled && !preview ? <View style={s.plans}>
        <Text style={s.caption}>{copy(
          "Apple charges your account at confirmation. Your subscription renews automatically each month or year unless you cancel at least 24 hours before renewal. Manage or cancel it in your Apple account.",
          "Apple cobra a tu cuenta al confirmar. La suscripción se renueva automáticamente cada mes o año, a menos que canceles al menos 24 horas antes de la renovación. Adminístrala o cancélala en tu cuenta de Apple.",
        )}</Text>
        {links.privacyUrl ? <Pressable accessibilityRole="link" onPress={() => openPolicy(links.privacyUrl!)} style={s.secondary}>
          <Text style={s.secondaryLabel}>{t("Privacy policy")}</Text>
        </Pressable> : null}
        {links.termsUrl ? <Pressable accessibilityRole="link" onPress={() => openPolicy(links.termsUrl!)} style={s.secondary}>
          <Text style={s.secondaryLabel}>{t("Terms & license information")}</Text>
        </Pressable> : null}
      </View> : null}
      <View style={s.benefits}>
        <Text accessibilityRole="header" style={s.sectionTitle}>{copy("One Pro plan includes", "Un plan Pro incluye")}</Text>
        {[
          copy("Fill, Wire and advanced bending tools", "Llenado, cables y herramientas de doblado avanzado"),
          copy("More active jobs, pins and panel presets", "Más trabajos activos, cálculos fijados y ajustes de panel"),
          copy("Unlimited quiz sets with explanations", "Cuestionarios sin límite con explicaciones"),
        ].map(benefit => <View key={benefit} style={s.benefit}>
          <Text style={s.check} aria-hidden>✓</Text><Text style={s.benefitLabel}>{benefit}</Text>
        </View>)}
      </View>
    </ScrollView>
    <View style={s.footer}>
      {message && !busy ? <Text accessibilityLiveRegion="polite" style={s.noticeText}>{message}</Text> : null}
      <Pressable accessibilityRole="button" disabled={busy || (!active && !canBuy)}
        accessibilityState={{ disabled: busy || (!active && !canBuy) }}
        onPress={primaryAction} style={!busy && (active || canBuy) ? s.actionButton : s.disabledButton}>
        <Text style={!busy && (active || canBuy) ? s.actionText : s.disabledLabel}>{transactionLabel || actionLabel}</Text>
      </Pressable>
      {!active ? <Pressable accessibilityRole="button" disabled={busy} onPress={closeOffer} style={s.secondary}>
        <Text style={s.secondaryLabel}>{context.cancel}</Text>
      </Pressable> : null}
    </View>
  </SafeAreaView>;
}

const useStyles = defineStyles(({ colors: c }) => ({
  safe: { flex: 1, backgroundColor: c.bg },
  scroll: { flex: 1 },
  headerTitle: { flex: 1, fontFamily: Fonts.heading, fontSize: FontSize.title, color: c.text },
  content: { alignSelf: "center", width: "100%", maxWidth: Layout.contentWidth, paddingHorizontal: Space.md, paddingTop: Space.xs, gap: Space.sm, paddingBottom: Space.lg },
  intro: { gap: Space.xs },
  previewLabel: { color: c.textMuted, fontSize: FontSize.caption, lineHeight: 18 },
  proBadge: { alignSelf: "flex-start", backgroundColor: c.primarySoft, borderRadius: Radius.round, paddingHorizontal: Space.xs, paddingVertical: Space.xxs },
  proBadgeLabel: { color: c.primary, fontSize: FontSize.caption, lineHeight: 16, fontWeight: "600", letterSpacing: 0.5 },
  freeNote: { color: c.textMuted, fontSize: FontSize.label, lineHeight: 20 },
  mark: { width: 44, height: 44, borderRadius: Radius.control, justifyContent: "center", alignItems: "center", backgroundColor: c.primarySoft },
  markLabel: { color: c.primary, fontFamily: Fonts.heading, fontSize: FontSize.heading },
  title: { color: c.text, fontFamily: Fonts.heading, fontSize: FontSize.heading, lineHeight: 32, fontWeight: "500" },
  body: { color: c.textMuted, fontSize: FontSize.body, lineHeight: 22 },
  notice: { backgroundColor: c.primarySoft, borderRadius: Radius.control, padding: Space.sm, gap: Space.xxs },
  noticeTitle: { color: c.text, fontSize: FontSize.label, fontWeight: "600" },
  noticeText: { color: c.text, fontSize: FontSize.label, lineHeight: 20 },
  subscription: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: Radius.card, padding: Space.sm, gap: Space.xs },
  record: { gap: Space.xxs },
  benefits: { borderTopWidth: 1, borderColor: c.border, gap: Space.xs, paddingTop: Space.sm },
  sectionTitle: { color: c.text, fontSize: FontSize.body, fontWeight: "600" },
  benefit: { flexDirection: "row", alignItems: "flex-start", gap: Space.xs },
  check: { color: c.primary, fontSize: FontSize.label, fontWeight: "700" },
  benefitLabel: { color: c.text, flex: 1, fontSize: FontSize.label, lineHeight: 19 },
  plans: { gap: Space.xs },
  planHeading: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", justifyContent: "space-between", gap: Space.xxs },
  previewNote: { borderLeftWidth: 2, borderLeftColor: c.primary, paddingLeft: Space.sm, gap: Space.xxs, marginVertical: Space.xxs },
  plan: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: Space.xs, padding: Space.sm, borderWidth: 1, borderColor: c.border, borderRadius: Radius.control, backgroundColor: c.surface },
  selected: { backgroundColor: c.primarySoft, borderColor: c.primary },
  radio: { width: 18, height: 18, flexShrink: 0, borderRadius: Radius.round, borderWidth: 1, borderColor: c.borderStrong, alignItems: "center", justifyContent: "center" },
  radioSelected: { borderColor: c.primary },
  radioDot: { width: 10, height: 10, borderRadius: Radius.round, backgroundColor: c.primary },
  planCopy: { flex: 1, flexShrink: 1, minWidth: 0, gap: Space.xxs },
  planName: { color: c.text, fontSize: FontSize.subtitle, fontWeight: "600" },
  priceCopy: { alignItems: "flex-end", flexShrink: 0 },
  price: { color: c.text, fontSize: FontSize.title, fontWeight: "700", fontVariant: ["tabular-nums"] },
  caption: { color: c.textMuted, fontSize: FontSize.caption, lineHeight: 18 },
  unavailable: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: Radius.card, padding: Space.sm, gap: Space.xs },
  retry: { minHeight: Layout.touchTarget, justifyContent: "center", alignItems: "center", backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border, borderRadius: Radius.control, padding: Space.sm },
  footer: { alignSelf: "center", width: "100%", maxWidth: Layout.contentWidth, backgroundColor: c.bg, borderTopWidth: 1, borderColor: c.border, paddingHorizontal: Space.md, paddingTop: Space.xs, paddingBottom: Space.xxs },
  disabledButton: { minHeight: Layout.touchTarget, borderRadius: Radius.control, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border, alignItems: "center", justifyContent: "center", padding: Space.sm },
  disabledLabel: { color: c.textMuted, fontSize: FontSize.body, textAlign: "center" },
  actionButton: { minHeight: Layout.touchTarget, borderRadius: Radius.control, backgroundColor: c.action, alignItems: "center", justifyContent: "center", padding: Space.sm },
  actionText: { color: c.inverseText, fontSize: FontSize.body, fontWeight: "600", textAlign: "center" },
  secondary: { minHeight: Layout.touchTarget, justifyContent: "center", alignItems: "center", padding: Space.xs },
  secondaryLabel: { color: c.primary, fontSize: FontSize.label, fontWeight: "600", textAlign: "center" },
}));
