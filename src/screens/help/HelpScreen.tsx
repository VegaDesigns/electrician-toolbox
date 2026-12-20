import { useI18n } from "../../i18n";
import { useBetaAccess } from "../../beta";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Linking, Platform, ScrollView, Share, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { copyText } from "../../utils/copyText";
import { BackButton } from "../../components/BackButton";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { FormField } from "../../components/FormField";
import { ScreenHeader, ScreenTitle } from "../../components/ScreenHeader";
import { getReleaseLinks, releaseConfiguration } from "../../config/release";
import { useLeaveGuard } from "../../hooks/useLeaveGuard";
import { defineStyles, Fonts, FontSize, Layout, Radius, Space } from "../../theme";
import { returnHome } from "../../utils/navigation";
import { getAppReportInfo } from "../../utils/support/appInfo";
import { createProblemReport, type ReportDraft } from "../../utils/support/report";

type Section = "start" | "data" | "electrical" | "report";
const tools = ["General", "Workpad", "Panel Colors", "Jobsite Lists", "Fill Guide", "Wire Guide", "Trade Talk", "Bending", "Learn"];

export default function HelpScreen() {
  const { t, language } = useI18n();
  const beta = useBetaAccess();
  const s = useStyles();
  const [section, setSection] = useState<Section | null>(null);
  const [draft, setDraft] = useState<ReportDraft>({ tool: "General", details: "", expected: "" });
  const [reviewing, setReviewing] = useState(false);
  const [handled, setHandled] = useState(false);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const revision = useRef(0);
  const [status, setStatus] = useState<{ text: string; error: boolean } | null>(null);
  const info = getAppReportInfo();
  const links = getReleaseLinks();
  const report = createProblemReport(draft, info, language);
  const guard = useLeaveGuard(Boolean(draft.details.trim() || draft.expected.trim()) && !handled);

  function edit(next: Partial<ReportDraft>) {
    revision.current++;
    setDraft(current => ({ ...current, ...next }));
    setHandled(false);
    setReviewing(false);
    setStatus(null);
  }
  function toggle(next: Section) { setSection(current => current === next ? null : next); }
  async function openLink(url: string) {
    try { await Linking.openURL(url); }
    catch { setStatus({ text: "Could not open that link. Check your connection or try again later.", error: true }); }
  }
  async function sendReport(copy: boolean) {
    if (sending.current || !draft.details.trim()) return;
    const submitted = revision.current;
    sending.current = true;
    setBusy(true);
    setStatus(null);
    try {
      if (copy) {
        if (!await copyText(report)) throw new Error("Clipboard unavailable");
        if (revision.current !== submitted) return;
        setHandled(true);
        setStatus({ text: "Report copied. Paste it into a message to your tester contact.", error: false });
      } else {
        const result = await Share.share({ title: `${info.appName} ${t("feedback")}`, message: report });
        // Web Share resolves without the native action object on success.
        if (revision.current === submitted && result?.action !== Share.dismissedAction) {
          setHandled(true);
          setStatus({ text: "Share sheet opened. Delivery is handled by the app you chose.", error: false });
        }
      }
    } catch (error) {
      if (revision.current !== submitted || (!copy && error instanceof Error && error.name === "AbortError")) return;
      setStatus({ text: copy ? "Could not copy. Your report is still here; try again." : "Could not open sharing. Try Copy report instead.", error: true });
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function sectionButton(id: Section, title: string, subtitle: string) {
    return <Pressable accessibilityRole="button" accessibilityState={{ expanded: section === id }} aria-expanded={section === id} onPress={() => toggle(id)} style={s.sectionButton}>
      <View style={s.grow}><Text style={s.sectionTitle}>{t(title)}</Text><Text style={s.muted}>{t(subtitle)}</Text></View>
      <Text style={s.chevron}>{section === id ? "−" : "+"}</Text>
    </Pressable>;
  }

  return <SafeAreaView style={s.safe}>
    <ScreenHeader><BackButton onPress={returnHome} /><ScreenTitle>{t("Help & app information")}</ScreenTitle></ScreenHeader>
    <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={s.content}>

        {sectionButton("start", "Getting started", "A few useful habits for the jobsite")}
        {section === "start" ? <View style={s.section}>
          <Text style={s.body}>{t("Workpad · Enter an equation and press =. Tap a digit to edit it. Use the lower “ft” and “in” keys to enter measurements. Tap ½ to choose a fraction. At the top, choose “ft / in” or “in” for the answer. Open Format beside the precision setting to adjust rounding or show decimal feet or inches.")}</Text>
          <Text style={s.body}>{t("Panel Colors · Choose the scheme that matches the verified panel, enter a circuit, then press Enter. Nearby circuits use the same setup.")}</Text>
          <Text style={s.body}>{t("Jobsite Lists · Start a fresh list for a job. Add materials with quantities and separate notes. Editing a quantity keeps the remaining material easy to track.")}</Text>
          <Text style={s.body}>{t("Fill Guide and Wire Guide · Check every input and the tool’s limitations before using a result. Fill space and conductor ampacity are different checks.")}</Text>
          <Text style={s.body}>{t("Bending · Confirm the conduit and your bender’s markings. Read the answer, then use the mark and finished views as an illustration—not a scale drawing.")}</Text>
          <Text style={s.body}>{t("Trade Talk · Search a trade term or slang phrase. Regional wording can differ.")}</Text>
          <Text style={s.body}>{t("Learn · Open a lesson or try the circuit. Quiz history lets you resume a set or review your answers.")}</Text>
          <Text style={s.muted}>{t("Use the top-left arrow to return home. Core tools work offline after the app is installed; opening external references needs a connection.")}</Text>
        </View> : null}
        {sectionButton("data", "Your data & privacy", "Local saves, manual backups, and sharing")}
        {section === "data" ? <View style={s.section}>
          <Text style={s.body}>{t("Saved lists and notes, panel presets, calculator history, and tool preferences are stored on this device. There is no app account or automatic cross-device sync.")}</Text>
          <Text style={s.body}>{t("Unfinished forms and fill calculations are session-only. Closing the app can clear them. They are not part of a backup.")}</Text>
          <Text style={s.body}>{t("A manual backup contains saved work and preferences, including job names and notes. The exported file is not encrypted by this app. Save it somewhere you trust. Anyone with the file may be able to read it.")}</Text>
          <Text style={s.body}>{t("Restoring a backup replaces saved app data after confirmation; it does not merge jobs. Export a current backup first. Device loss, clearing app storage, or deleting the app can remove local data.")}</Text>
          <Text style={s.body}>{t("Copy and Share send only the content you choose to your clipboard or selected app. Feedback below does not automatically attach your lists, history, or presets. Avoid including customer details or access codes.")}</Text>
          <Text style={s.body}>{t("Quiz answers and the daily allowance stay on this device and are excluded from backups.")}</Text>
          {beta.enabled ? <>
            <Text style={s.body}>{t("This field test switches Free and Pro access locally. Mock upgrades do not charge you or create an Apple subscription. The RevenueCat connection and real purchases are off in this build.")}</Text>
            <Text style={s.body}>{t("Your test mode is saved separately on this device and is not included in manual backups. Changing modes does not delete saved work or establish a paid subscription.")}</Text>
          </> : <>
          {!releaseConfiguration.paymentsEnabled && <Text style={s.body}>{t("New subscriptions are disabled in this build. Free limits apply unless an active subscription is verified.")}</Text>}
          <Text style={s.body}>{t("WirIQ checks Pro access with RevenueCat. Your saved jobs and backups remain available in Free.")}</Text>
          <Text style={s.body}>{t("The iPhone app can contact RevenueCat at startup, including for Free users. Browser and Expo Go previews skip this connection. RevenueCat uses a generated customer ID and processes technical app/device details, the connection's IP address, check-in times and purchase records when present.")}</Text>
          <Text style={s.body}>{t("RevenueCat's SDK can read the current tracking-permission status without requesting permission. Job names, notes, lists, calculator history and panel presets are not sent to RevenueCat. Optional contact collection, advertising integrations and extra diagnostics are off.")}</Text>
          </>}
          <Text style={s.body}>{t("There is no app login or advertising. Subscription records are separate from manual backups. Update checks may contact Expo. Expo Go, TestFlight, your device and apps you share to have their own data practices.")}</Text>
          {!links.privacyUrl && <Text style={s.muted}>{t("This is a description of the current test build, not a finalized privacy policy. Public policy and contact details must be approved before launch.")}</Text>}
          <Pressable accessibilityRole="button" onPress={() => guard.requestLeave(() => router.push("/backup"))} style={s.secondary}><Text style={s.link}>{t("Backup & restore")}</Text></Pressable>
        </View> : null}
        {sectionButton("electrical", "Using electrical results", "Confirm the installation, not just the number")}
        {section === "electrical" ? <View style={s.section}>
          <Text style={s.body}>{t("These tools are calculation and reference aids. A result is not an inspection, code approval, or a complete installation design. Confirm the code edition adopted for the job, local amendments, equipment ratings, and manufacturer instructions.")}</Text>
          <Text style={s.body}>{t("Panel colors show the selected convention—not proof of conductor identity or whether a circuit is safe. Verify the actual panel and circuit before work.")}</Text>
          <Text style={s.body}>{t("For fill and ampacity, verify conductor type, insulation, terminal ratings, temperature, conductor count, and tool assumptions. Some installation conditions are outside the simplified tools.")}</Text>
          <Text style={s.body}>{t("Bender deductions and markings depend on the tool and conduit. Check your tool rather than assuming a generic value applies.")}</Text>
          <View style={s.notice}><Text style={s.noticeText}>{t("Pre-release verification is still in progress. Do not use this test build as the sole basis for electrical work. Have questionable results checked by a qualified electrician.")}</Text></View>
        </View> : null}
        {sectionButton("report", "Report a problem", "Review a report, then choose how to share it")}
        {section === "report" ? <View style={s.section}>
          <Text style={s.muted}>{t("During testing, send feedback to the person who invited you. Nothing is sent automatically. Your draft is not saved if you close the app.")}</Text>
          <Text style={s.label}>{t("Which tool?")}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={t("Tool for feedback")} style={s.chips}>{tools.map(tool => <Pressable key={tool} accessibilityRole="radio" aria-checked={draft.tool === tool} accessibilityState={{ checked: draft.tool === tool }} onPress={() => edit({ tool })} style={[s.chip, draft.tool === tool && s.chipSelected]}><Text style={[s.chipText, draft.tool === tool && s.link]}>{draft.tool === tool ? "✓ " : ""}{t(tool)}</Text></Pressable>)}</View>
          <Text style={s.label}>{t("What happened?")}</Text>
          <FormField accessibilityLabel={t("What happened and steps to repeat")} placeholder={t("What did you tap or type? What happened next?")} multiline textAlignVertical="top" maxLength={3000} value={draft.details} onChangeText={details => edit({ details })} style={s.reportInput} />
          <Text style={s.label}>{t("What did you expect?")}{" "}<Text style={s.muted}>{t("(optional)")}</Text></Text>
          <FormField accessibilityLabel={t("Expected behavior, optional")} placeholder={t("What should have happened?")} multiline textAlignVertical="top" maxLength={1500} value={draft.expected} onChangeText={expected => edit({ expected })} style={s.expectedInput} />
          <Text style={s.muted}>{t("The report includes your text plus app version, build when available, operating system, and preview type. No device identifier, job contents, or screenshot is attached.")}</Text>
          {!reviewing ? <Pressable accessibilityRole="button" disabled={!draft.details.trim()} onPress={() => { setReviewing(true); setStatus(null); }} style={[s.primary, !draft.details.trim() && s.disabled]}><Text style={s.primaryText}>{t("Review report")}</Text></Pressable> : <>
            <Text style={s.label}>{t("Exactly what will be shared")}</Text>
            <View style={s.preview}><Text selectable style={s.previewText}>{report}</Text></View>
            <View style={s.actions}>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => void sendReport(false)} style={[s.primary, s.flex, busy && s.disabled]}><Text style={s.primaryText}>{t("Share report")}</Text></Pressable>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => void sendReport(true)} style={[s.secondary, s.flex, busy && s.disabled]}><Text style={s.link}>{t("Copy report")}</Text></Pressable>
            </View>
            {links.supportEmail ? <Pressable accessibilityRole="button" onPress={() => void openLink(`mailto:${links.supportEmail}?subject=${encodeURIComponent(`${info.appName} ${t("feedback")}`)}&body=${encodeURIComponent(report)}`)} style={s.secondary}><Text style={s.link}>{t("Email support")}</Text></Pressable> : null}
          </>}
        </View> : null}
        {status ? <View accessibilityRole={status.error ? "alert" : undefined} accessibilityLiveRegion="polite" style={[s.notice, status.error && s.error]}><Text style={status.error ? s.errorText : s.noticeText}>{t(status.text)}</Text><Pressable accessibilityRole="button" accessibilityLabel={t("Dismiss feedback message")} onPress={() => setStatus(null)} style={s.dismiss}><Text style={status.error ? s.errorText : s.link}>{t("Dismiss")}</Text></Pressable></View> : null}
        {(links.supportUrl || links.privacyUrl || links.termsUrl) ? <View style={s.section}>
          {links.supportUrl ? <Pressable accessibilityRole="link" onPress={() => void openLink(links.supportUrl!)} style={s.secondary}><Text style={s.link}>{t("Customer support")}</Text></Pressable> : null}
          {links.privacyUrl ? <Pressable accessibilityRole="link" onPress={() => void openLink(links.privacyUrl!)} style={s.secondary}><Text style={s.link}>{t("Privacy policy")}</Text></Pressable> : null}
          {links.termsUrl ? <Pressable accessibilityRole="link" onPress={() => void openLink(links.termsUrl!)} style={s.secondary}><Text style={s.link}>{t("Terms & license information")}</Text></Pressable> : null}
        </View> : null}
        <View style={s.footer}><Text style={s.muted}>{info.appName}</Text><Text selectable style={s.muted}>{t("Version")}{" "}{info.version}{info.build ? ` · ${t("Build")} ${info.build}` : ""}</Text><Text style={s.small}>{t(info.environment)}{info.osVersion ? ` · ${info.platform} ${info.osVersion}` : ""}</Text></View>
      </ScrollView>
    </KeyboardAvoidingView>
    {guard.dialog}
  </SafeAreaView>;
}

const useStyles = defineStyles(({ colors: c }) => ({
  safe: { flex: 1, backgroundColor: c.bg },
  flex: { flex: 1 },
  grow: { flex: 1, gap: Space.xxs },
  title: { flex: 1, color: c.text, fontFamily: Fonts.heading, fontWeight: "700", letterSpacing: -0.35, fontSize: FontSize.title },
  content: { width: "100%", maxWidth: Layout.contentWidth, alignSelf: "center", paddingHorizontal: Space.md, paddingTop: Space.sm, paddingBottom: Space.xl, gap: Space.sm },
  intro: { color: c.textMuted, fontSize: FontSize.body, lineHeight: 24, marginBottom: Space.xs },
  sectionButton: { flexDirection: "row", alignItems: "center", gap: Space.sm, minHeight: Layout.touchTarget, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: Radius.card, padding: Space.md },
  sectionTitle: { color: c.text, fontFamily: Fonts.heading, fontWeight: "700", letterSpacing: -0.35, fontSize: FontSize.section },
  chevron: { color: c.primary, fontSize: FontSize.title, width: 24, textAlign: "center" },
  section: { gap: Space.md, padding: Space.md, backgroundColor: c.surface, borderRadius: Radius.card, borderWidth: 1, borderColor: c.border },
  body: { color: c.text, fontSize: FontSize.body, lineHeight: 24 },
  muted: { color: c.textMuted, fontSize: FontSize.label, lineHeight: 21 },
  small: { color: c.textMuted, fontSize: FontSize.caption, lineHeight: 18 },
  label: { color: c.text, fontSize: FontSize.body, fontWeight: "600" },
  secondary: { minHeight: Layout.touchTarget, borderRadius: Radius.control, justifyContent: "center", alignItems: "center", padding: Space.sm, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.border },
  primary: { minHeight: Layout.touchTarget, borderRadius: Radius.control, justifyContent: "center", alignItems: "center", padding: Space.sm, backgroundColor: c.action },
  primaryText: { color: c.inverseText, fontSize: FontSize.body, fontWeight: "600", textAlign: "center" },
  link: { color: c.primary, fontSize: FontSize.label, fontWeight: "500", textAlign: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: Space.xs },
  chip: { minHeight: Layout.touchTarget, paddingHorizontal: Space.sm, paddingVertical: Space.xs, borderRadius: Radius.control, borderWidth: 1, borderColor: c.border, justifyContent: "center", backgroundColor: c.surface2 },
  chipSelected: { borderColor: c.primary, backgroundColor: c.primarySoft },
  chipText: { color: c.text, fontSize: FontSize.label },
  reportInput: { minHeight: 120 },
  expectedInput: { minHeight: 88 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: Space.xs },
  disabled: { opacity: 0.5 },
  preview: { backgroundColor: c.surface2, padding: Space.md, borderRadius: Radius.control },
  previewText: { color: c.text, fontSize: FontSize.label, lineHeight: 21 },
  notice: { backgroundColor: c.primarySoft, padding: Space.md, borderRadius: Radius.control, gap: Space.xs },
  noticeText: { color: c.text, fontSize: FontSize.label, lineHeight: 21 },
  error: { backgroundColor: c.errorSoft },
  errorText: { color: c.error, fontSize: FontSize.label, lineHeight: 21 },
  dismiss: { minHeight: Layout.touchTarget, alignSelf: "flex-start", justifyContent: "center", paddingHorizontal: Space.sm },
  footer: { paddingVertical: Space.md, alignItems: "center", gap: Space.xxs },
}));
