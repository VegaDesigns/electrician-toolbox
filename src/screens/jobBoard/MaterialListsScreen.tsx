import { AppIcon } from "../../components/AppIcon";
import { ListCheck, ListMark, ListProgress } from "./ListDetails";
import { summarizeList } from "./jobSummary";
import { ToolArt } from "../../components/ToolArt";
import { useI18n } from "../../i18n";
import { useBetaAccess } from "../../beta";
import { addBetaActiveList, betaActiveListRequiresPro, BetaUsageLimitError, reopenBetaList } from "../../utils/purchases/betaUsageMutations";
import { useSessionField } from "../../hooks/useSessionField";
import { materialListDraft } from "../../state/materialListDraft";
import { FormField } from "../../components/FormField";
import { ScreenHeader, ScreenTitle } from "../../components/ScreenHeader";
import { useLeaveGuard } from "../../hooks/useLeaveGuard";
import { useStoredValue } from "../../hooks/useStoredValue";
import { materialListsStore } from "../../state/preferenceStores";
import { StorageStatus } from "../../components/StorageStatus";
import { TimedUndoBar } from "../../components/TimedUndoBar";
import { formatMaterialList } from "../../utils/jobBoard/materialListShare";
import * as Clipboard from "expo-clipboard";
import { router } from "expo-router";
import { returnHome } from "../../utils/navigation";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { BackButton } from "../../components/BackButton";
import { Space, Layout , Radius, FontSize, Fonts } from "../../theme/tokens";
import { useAppTheme, defineStyles } from "../../theme";
import React, { useRef, useState } from "react";
import { Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { useStyles as useFillStyles } from "../conduitFill/styles";
import { editLine, restoreLine, materialParts, materialText, listEntryIssue, validQuantityInput, type ListLine, type MaterialList, type MaterialLists } from "../../utils/jobBoard/materialLists";

function newId() { return `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
type Removed = { kind: "item"; listId: string; line: ListLine; index: number } | { kind: "list"; list: MaterialList; index: number };

function SwipeList({ list, open, action }: { list: MaterialList; open: () => void; action: (type: "finish" | "delete") => void }) {
  const s = useLocalStyles();
  const { t } = useI18n();

  const swipe = useRef<{ close: () => void } | null>(null);
  const isRevealed = useRef(false);
  const ignoreTapUntil = useRef(0);
  // Web uses layout-based measurement; native uses UI-thread animations.
  const SwipeRow = Platform.OS === "web" ? BrowserSwipeRow : ReanimatedSwipeable;
  const summary = summarizeList(list);
  return <SwipeRow ref={(value: { close: () => void } | null) => { swipe.current = value; }} enabled={!list.completed} friction={1} leftThreshold={45} rightThreshold={45}
    dragOffsetFromLeftEdge={18} dragOffsetFromRightEdge={18} overshootLeft={false} overshootRight={false}
    enableTrackpadTwoFingerGesture containerStyle={s.swipeContainer}
    onSwipeableOpenStartDrag={() => { isRevealed.current = true; }}
    onSwipeableWillOpen={() => { isRevealed.current = true; ignoreTapUntil.current = Date.now() + 300; }}
    onSwipeableClose={() => { isRevealed.current = false; }}
    renderLeftActions={() => <Pressable accessibilityRole="button" accessibilityLabel={t("Delete list")} onPress={() => { swipe.current?.close(); action("delete"); }} style={[s.swipeAction, s.swipeDelete]}><Text style={s.swipeSymbol}>×</Text><Text style={s.swipeLabel}>{t("Delete")}</Text></Pressable>}
    renderRightActions={() => <Pressable accessibilityRole="button" accessibilityLabel={t("Mark completed")} onPress={() => { swipe.current?.close(); action("finish"); }} style={[s.swipeAction, s.swipeFinish]}><Text style={s.swipeSymbol}>✓</Text><Text style={s.swipeLabel}>{t("Finished")}</Text></Pressable>}>
    <Pressable accessibilityRole="button" onPress={() => { if (Date.now() < ignoreTapUntil.current) return; if (isRevealed.current) swipe.current?.close(); else open(); }} style={s.listCard}>
      <View style={s.cardHeading}>
        <View style={s.listMark}><ListMark name="clipboard" size={21} /></View>
        <Text style={[s.title, s.cardTitle]}>{list.title.trim() || t("Untitled list")}</Text>
        <AppIcon name="right" size={18} />
      </View>
      <View style={s.countRow}>
        <Text style={s.countLabel}>
          {summary.total ? t("{{left}} left · {{total}} materials", { left: summary.remaining, total: summary.total }) : t("No materials")}
          {summary.notes ? t(" · Notes: {{count}}", { count: summary.notes }) : ""}
        </Text>
        {summary.total > 0 && <Text style={s.percent}>{summary.percent}%</Text>}
      </View>
      {summary.total > 0 && <ListProgress percent={summary.percent} />}
    </Pressable>
  </SwipeRow>;
}

const BrowserSwipeRow = React.forwardRef<{ close: () => void }, React.ComponentProps<typeof ReanimatedSwipeable>>(function BrowserSwipeRow(props, ref) {
  const [offset, setOffset] = useState(0);
  const start = useRef<{ x: number; y: number; offset: number } | null>(null);
  const dragged = useRef(false);
  function close() { setOffset(0); props.onSwipeableClose?.("left" as never); }
  React.useImperativeHandle(ref, () => ({ close }));
  return <View style={props.containerStyle}>
    <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, flexDirection: "row" }}>{offset > 0 ? props.renderLeftActions?.({} as never, {} as never, { close } as never) : null}</View>
    <View style={{ position: "absolute", top: 0, bottom: 0, right: 0, flexDirection: "row" }}>{offset < 0 ? props.renderRightActions?.({} as never, {} as never, { close } as never) : null}</View>
    <View style={{ transform: [{ translateX: offset }] }} {...{ onClickCapture: (event: { stopPropagation: () => void; preventDefault: () => void }) => { if (dragged.current) { event.stopPropagation(); event.preventDefault(); dragged.current = false; } } }}
      onPointerDown={(event) => { dragged.current = false; start.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY, offset }; }}
      onPointerMove={(event) => { const point = start.current; if (!point || !props.enabled) return; const dx = event.nativeEvent.pageX - point.x; if (Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(event.nativeEvent.pageY - point.y)) { dragged.current = true; setOffset(Math.max(-104, Math.min(104, point.offset + dx))); } }}
      onPointerUp={(event) => { const point = start.current; start.current = null; if (!point || !props.enabled) return; const dx = event.nativeEvent.pageX - point.x; if (Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(event.nativeEvent.pageY - point.y)) { dragged.current = true; const total = point.offset + dx; setOffset(Math.abs(total) > 45 ? Math.sign(total) * 104 : 0); if (Math.abs(total) > 45) props.onSwipeableWillOpen?.("left" as never); } }}
      onPointerCancel={() => { start.current = null; close(); }}
      onStartShouldSetResponderCapture={() => false}
    >{props.children}</View>
  </View>;
});

export default function MaterialListsScreen() {
  const s = useLocalStyles();
  const { t, language } = useI18n();
  const beta = useBetaAccess();
  const testFree = beta.restricted && !beta.isPro;
  const fillStyles = useFillStyles();
  const { theme: { colors: Colors } } = useAppTheme();

  const stored = useStoredValue(materialListsStore);
  const { value: data, ready: loaded, saving, error } = stored;
  const [shareStatus, setShareStatus] = useState("");
  const [selectedId, setSelectedId] = useSessionField(materialListDraft, "selectedId");
  const [completedView, setCompletedView] = useState(false);
  const [editGroup, setEditGroup] = useState<"note" | "material" | null>(null);
  const [entry, setEntry] = useSessionField(materialListDraft, "entry");
  const [adding, setAdding] = useSessionField(materialListDraft, "adding");
  const [editing, setEditing] = useSessionField(materialListDraft, "editing");
  const [editText, setEditText] = useSessionField(materialListDraft, "editText");
  const [showOlderEdits, setShowOlderEdits] = useState(false);
  const [quantity, setQuantity] = useSessionField(materialListDraft, "quantity");
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [finishPrompt, setFinishPrompt] = useState(false);
  const [manage, setManage] = useSessionField(materialListDraft, "manage");
  const [nameDraft, setNameDraft] = useSessionField(materialListDraft, "nameDraft");
  const [removed, setRemoved] = useState<Removed[]>([]);
  const lastRemoval = removed.at(-1);
  const selected = data.lists.find((list) => list.id === selectedId);
  const historyLine = selected?.lines.find((line) => line.id === historyId);
  const pendingDraft = !!adding || !!editing;

  const leaveGuard = useLeaveGuard(stored.dirty || pendingDraft || manage === "rename");
  function persist(next: MaterialLists) { return stored.setValue(next); }
  function changeList(id: string, change: (list: MaterialList) => MaterialList) {
    return persist({ lists: materialListsStore.getSnapshot().value.lists.map((list) => list.id === id ? change(list) : list) });
  }
  function openList(list: MaterialList) { setEditGroup(null); setSelectedId(list.id); setEntry(""); setAdding(null); setEditing(null); }
  function createList() {
    const list: MaterialList = { id: newId(), title: "", lines: [], completed: false, createdAt: Date.now() };
    try {
      let created = false;
      void stored.setValue(current => {
        const next = addBetaActiveList(current, list, testFree);
        created = next !== current;
        return next;
      });
      if (created) openList(list);
    } catch (cause) {
      if (cause instanceof BetaUsageLimitError) beta.requirePro("jobsite-lists", "/job-board");
      else throw cause;
    }
  }
  function reopenList() {
    if (!selected) return;
    try {
      void stored.setValue(current => reopenBetaList(current, selected.id, testFree));
    } catch (cause) {
      if (cause instanceof BetaUsageLimitError) beta.requirePro("jobsite-lists", "/job-board");
      else throw cause;
    }
  }
  function addLines() {
    if (!selected || !adding || !canSubmitEntry) return;
    const line: ListLine = { id: newId(), text: adding === "note" ? entry.trim() : materialText(quantity, entry), done: false, previous: [], kind: adding };
    void changeList(selected.id, (list) => ({ ...list, lines: [...list.lines, line] }));
    setEntry(""); setAdding(null); Keyboard.dismiss();
  }
  function saveEdit() {
    if (!selected || !editing || !canSubmitEntry) return;
    void changeList(selected.id, (list) => ({ ...list, lines: list.lines.map((line) => line.id === editing ? editLine(line, line.kind === "note" ? editText : materialText(quantity, editText)) : line) }));
    setEditing(null); Keyboard.dismiss();
  }
  function removeItem(id: string) {
    if (!selected) return;
    const index = selected.lines.findIndex((line) => line.id === id);
    if (index < 0) return;
    setRemoved((items) => [...items, { kind: "item", listId: selected.id, line: selected.lines[index], index }]);
    void changeList(selected.id, (list) => ({ ...list, lines: list.lines.filter((line) => line.id !== id) }));
    setEditing(null); Keyboard.dismiss();
  }
  function removeList() {
    if (!selected) return;
    setRemoved((items) => [...items, { kind: "list", list: selected, index: materialListsStore.getSnapshot().value.lists.findIndex((list) => list.id === selected.id) }]);
    void persist({ lists: materialListsStore.getSnapshot().value.lists.filter((list) => list.id !== selected.id) });
    setManage(null); setSelectedId(null);
  }
  function undoRemoval() {
    const last = removed[removed.length - 1];
    if (!last) return;
    if (last.kind === "list") {
      const lists = [...materialListsStore.getSnapshot().value.lists];
      lists.splice(last.index, 0, last.list);
      void persist({ lists });
    } else {
      void changeList(last.listId, (list) => {
        const lines = [...list.lines]; lines.splice(last.index, 0, last.line);
        return { ...list, lines };
      });
    }
    setRemoved((items) => items.slice(0, -1));
  }
  function renameList() {
    if (!selected || nameIssue) return;
    void changeList(selected.id, (list) => ({ ...list, title: nameDraft.trim() }));
    setManage(null); Keyboard.dismiss();
  }
  async function finish() {
    if (!selected) return;
    if (await changeList(selected.id, (list) => ({ ...list, completed: true }))) {
      setFinishPrompt(false); setSelectedId(null); setCompletedView(false);
    }
  }
  async function shareList(copy: boolean) {
    if (!selected) return;
    setShareStatus("");
    try {
      const message = formatMaterialList(selected, language);
      if (copy) { await Clipboard.setStringAsync(message); setShareStatus(t("List copied.")); }
      else { await Share.share({ title: selected.title.trim() || t("Jobsite list"), message }); }
      setManage(null);
    } catch { setManage(null); setShareStatus(t("Couldn't share this list. Open List options to try again or copy it.")); }
  }
  const summary = selected ? summarizeList(selected) : null;
  const unchecked = summary?.remaining ?? 0;
  const shownLists = data.lists.filter((list) => list.completed === completedView);
  const canLeave = !saving && !(loaded && error) && !pendingDraft;
  const editedLine = selected?.lines.find((line) => line.id === editing);
  const isNoteEntry = adding === "note" || editedLine?.kind === "note";
  const inputText = editing ? editText : entry;
  const entryIssue = listEntryIssue(inputText, isNoteEntry ? null : quantity);
  const canSubmitEntry = !!inputText.trim() && !entryIssue;
  const canStep = validQuantityInput(quantity, "list");
  const nameIssue = listEntryIssue(nameDraft, null);
  function closeEntry() { setAdding(null); setEditing(null); setEntry(""); Keyboard.dismiss(); }
  function startAdd(kind: "material" | "note") { setEditGroup(null); setEditing(null); setEditText(""); setEntry(""); setQuantity("0"); setAdding(kind); }
  function startEdit(line: ListLine) { const parts = materialParts(line.text); setShowOlderEdits(false); setAdding(null); setEntry(""); setQuantity(line.kind === "note" ? "0" : parts.quantity); setEditText(line.kind === "note" ? line.text : parts.description); setEditing(line.id); }

  return <SafeAreaView edges={["top", "bottom"]} style={s.safe}>
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.safe}>
      <ScreenHeader>
        <BackButton accessibilityLabel={selected ? t("Back to lists") : t("Return to toolbox home")}
          onPress={() => selected ? leaveGuard.requestLeave(() => materialListDraft.reset()) : returnHome()} />
        <ScreenTitle>{selected ? t("Job") : t("Jobsite Lists")}</ScreenTitle>
        {selected ? <Pressable accessibilityRole="button" accessibilityLabel={t("List options")} disabled={!canLeave} onPress={() => setManage("options")} style={[s.optionsButton, !canLeave && s.disabled]}><AppIcon name="settings" size={24} color={Colors.primary} /></Pressable> : null}
      </ScreenHeader>
      <StorageStatus state={stored} onRetry={stored.retry} label={t("Jobsite lists")} />
      {shareStatus ? <Text accessibilityLiveRegion="polite" style={s.status}>{shareStatus}</Text> : null}
      {loaded && <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
        {!selected || !summary ? <>
          {!completedView ? <Pressable accessibilityRole="button" onPress={createList} style={s.primary}><Text style={s.primaryText}>{t("+ New list")}{betaActiveListRequiresPro(data, testFree) ? " · Pro" : ""}</Text></Pressable> : null}
          <View style={s.sectionHeader}><Text style={s.title}>{completedView ? t("Completed") : t("Active lists")}</Text>
            <Pressable accessibilityRole="button" onPress={() => setCompletedView(!completedView)} style={s.smallButton}><Text style={s.link}>{completedView ? t("Active lists") : t("Completed ({{count}})", { count: data.lists.filter((list) => list.completed).length })}</Text></Pressable></View>
          {!completedView && shownLists.length ? <Text style={s.muted}>{t("Swipe left to finish · right to delete")}</Text> : null}
          {shownLists.map((list) => <SwipeList key={list.id} list={list} open={() => openList(list)} action={(type) => { openList(list); if (type === "finish") setFinishPrompt(true); else setManage("delete"); }} />)}
          {!shownLists.length ? <View style={s.empty}><ToolArt id="job-board" size={98} /><Text style={s.emptyTitle}>{completedView ? t("No completed lists yet") : t("A fresh list for each job")}</Text><Text style={s.emptyText}>{completedView ? t("Completed lists stay here to reopen later.") : t("Keep job notes and materials together.")}</Text></View> : null}
          <Pressable accessibilityRole="button" onPress={() => leaveGuard.requestLeave(() => router.push("/previous-job-board"))} style={s.previous}><Text style={s.previousLink}>{t("Previous Job Board →")}</Text></Pressable>
        </> : <>
          <View style={s.runSummary}>
            <Pressable accessibilityRole="button" accessibilityLabel={t("Rename list")} disabled={!canLeave}
              onPress={() => { setNameDraft(selected.title); setManage("rename"); }} style={s.renameTarget}>
              <Text accessibilityRole="header" style={[s.name, s.lineBody]}>{summary.title || t("Name this job…")}</Text>
              <View style={s.renameIcon}><ListMark name="edit" size={20} /></View>
            </Pressable>
            <View style={s.countRow} accessibilityLiveRegion="polite">
              <Text style={s.countLabel}>{summary.total
                ? t("{{done}} of {{total}} materials collected", { done: summary.done, total: summary.total })
                : t("Notes and materials for this job")}</Text>
              {summary.total > 0 && <Text style={s.percent}>{summary.percent}%</Text>}
            </View>
            {summary.total > 0 && <ListProgress percent={summary.percent} />}
            {selected.completed && <Text style={s.completedLabel}>{t("Completed")}</Text>}
          </View>
          {(["material", "note"] as const).map(kind => {
            const lines = selected.lines.filter(line => (line.kind ?? "material") === kind);
            if (!lines.length) return null;
            const isEditing = editGroup === kind;
            const title = t(kind === "material" ? "Materials" : "Notes");
            return <View key={kind} style={s.group}>
              <View style={s.sectionHeader}>
                <Text accessibilityRole="header" style={s.title}>{title}</Text>
                {!selected.completed && <Pressable accessibilityRole="button"
                  accessibilityState={{ expanded: isEditing }}
                  accessibilityLabel={t(isEditing ? "Done" : "Edit") + ", " + title}
                  onPress={() => setEditGroup(isEditing ? null : kind)} style={s.groupEdit}>
                  <Text style={s.link}>{t(isEditing ? "Done" : "Edit")}</Text>
                </Pressable>}
              </View>
              <View style={s.paper}>
                {lines.map((line, index) => <View key={line.id} style={[s.line, index > 0 && s.divider]}>
                  {kind === "note" ? <View style={s.checkTarget}><ListMark name="note" color={Colors.textMuted} /></View>
                    : <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: line.done }}
                      accessibilityLabel={t("Collected: {{text}}", { text: line.text })} disabled={selected.completed || editing === line.id}
                      onPress={() => { void changeList(selected.id, list => ({
                        ...list, lines: list.lines.map(item => item.id === line.id ? { ...item, done: !item.done } : item),
                      })); }}
                      style={({ pressed }) => [s.checkTarget, pressed && s.pressed]}>
                      <ListCheck checked={line.done} />
                    </Pressable>}
                  <Pressable accessibilityRole="button" accessibilityLabel={t("Edit {{text}}", { text: line.text })}
                    disabled={selected.completed || !!editing} onPress={() => startEdit(line)}
                    style={({ pressed }) => [s.lineTextTarget, pressed && s.pressed]}>
                    <Text style={[s.lineText, kind !== "note" && line.done && s.doneText]}>{line.text}</Text>
                  </Pressable>
                  {selected.completed && kind === "material" && line.previous.length > 0 && (
                    <Pressable accessibilityRole="button" accessibilityLabel={t("View history") + ", " + line.text}
                      onPress={() => setHistoryId(line.id)} style={s.rowIcon}>
                      <ListMark name="history" />
                    </Pressable>
                  )}
                  {!selected.completed && isEditing && <>
                    <Pressable accessibilityRole="button" accessibilityLabel={t("Edit wording: {{text}}", { text: line.text }) + (kind !== "note" && line.previous.length ? t(", previously edited") : "")}
                      onPress={() => startEdit(line)} style={s.rowIcon}>
                      <ListMark name="edit" />
                      {kind !== "note" && line.previous.length > 0 && <View pointerEvents="none" style={s.editDot} />}
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={t("Remove {{text}}", { text: line.text })}
                      disabled={saving || !!error} onPress={() => removeItem(line.id)} style={s.rowIcon}>
                      <ListMark name="delete" color={Colors.error} />
                    </Pressable>
                  </>}
                </View>)}
              </View>
            </View>;
          })}
          {!selected.completed ? <View style={s.addActions}>
            <Pressable accessibilityRole="button" disabled={!!editing} onPress={() => startAdd("material")} style={s.primary}>
              <Text style={s.primaryText}>{t("+ Add item")}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" disabled={!!editing} onPress={() => startAdd("note")} style={s.addNote}>
              <Text style={s.link}>{t("+ Add note")}</Text>
            </Pressable>
          </View> : <Pressable accessibilityRole="button" onPress={reopenList} style={s.primary}>
            <Text style={s.primaryText}>{t("Reopen list")}{betaActiveListRequiresPro(data, testFree) ? " · Pro" : ""}</Text>
          </Pressable>}
        </>}
      </ScrollView>}
      <Modal transparent animationType="slide" visible={loaded && (!!adding || !!editing)} onRequestClose={closeEntry}>
        <SafeAreaProvider><SafeAreaView edges={["top", "bottom"]} style={s.entryModalSafe}>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={s.entryKeyboard}>
            {adding || editing ? <View style={[fillStyles.sheet, s.entrySheet]}>
              <View style={fillStyles.sheetHandle} />
              <View style={fillStyles.sheetHeader}><View><Text style={fillStyles.sheetEyebrow}>{t("JOBSITE LISTS")}</Text><Text style={fillStyles.sheetTitle}>{t(editing ? (isNoteEntry ? "Edit note" : "Edit item") : (isNoteEntry ? "Add note" : "Add item"))}</Text></View></View>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.entryContent}>
                {!isNoteEntry && editedLine?.previous.length ? <View style={s.previousPanel}>
                  <Text style={s.muted}>{t("Previously: ")} <Text style={s.previousText}>{editedLine.previous[editedLine.previous.length - 1]}</Text></Text>
                  <View style={s.actions}>
                    {editedLine.previous.length > 1 ? <Pressable accessibilityRole="button" onPress={() => setShowOlderEdits(!showOlderEdits)} style={s.smallButton}><Text style={s.link}>{showOlderEdits ? t("Hide history") : t("View history")}</Text></Pressable> : null}
                    <Pressable accessibilityRole="button" disabled={saving || !!error} onPress={() => {
                      if (selected) void changeList(selected.id, (list) => ({ ...list, lines: list.lines.map((line) => line.id === editedLine.id ? restoreLine(line) : line) }));
                      closeEntry();
                    }} style={s.smallButton}><Text style={s.link}>{t("Restore previous")}</Text></Pressable>
                  </View>
                  {showOlderEdits ? editedLine.previous.slice(0, -1).reverse().map((text, index) => <Text key={index} style={s.muted}>{text}</Text>) : null}
                </View> : null}
                {!isNoteEntry ? <><Text style={s.muted}>{t("Quantity")} {Number(quantity) === 0 ? t("· No quantity") : ""}</Text><View style={[s.actions, { flexWrap: "nowrap" }]}>
                  <Pressable accessibilityRole="button" accessibilityLabel={t("Decrease quantity")} disabled={!canStep || Number(quantity) <= 0} onPress={() => setQuantity(String(Number(quantity) - 1))} style={s.cancelButton}><Text style={s.buttonText}>−</Text></Pressable>
                  <FormField accessibilityLabel={t("Quantity")} keyboardType="number-pad" selectTextOnFocus value={quantity} onChangeText={setQuantity} style={[s.modalInput, { flex: 1, minWidth: 0, textAlign: "center" }]} />
                  <Pressable accessibilityRole="button" accessibilityLabel={t("Increase quantity")} disabled={!canStep || Number(quantity) >= 999999} onPress={() => setQuantity(String(Number(quantity) + 1))} style={s.cancelButton}><Text style={s.buttonText}>+</Text></Pressable>
                </View></> : null}
                <FormField key={`${editing ?? adding}`} accessibilityLabel={isNoteEntry ? t("Note text") : t("Material text")} autoFocus multiline={isNoteEntry} blurOnSubmit returnKeyType="done" submitBehavior="submit" onSubmitEditing={editing ? saveEdit : addLines} placeholder={isNoteEntry ? t("What should you remember?") : t("Couplings")} placeholderTextColor={Colors.textMuted} value={editing ? editText : entry} onChangeText={editing ? setEditText : setEntry} style={[s.modalInput, isNoteEntry && s.noteInput]} />
                {entryIssue ? <Text accessibilityRole="alert" style={s.error}>{t(entryIssue)}</Text> : null}
                <View style={s.actions}><Pressable accessibilityRole="button" disabled={!canSubmitEntry} onPress={editing ? saveEdit : addLines} style={[s.primary, s.grow, !canSubmitEntry && s.disabled]}><Text style={s.primaryText}>{editing ? t("Save") : t("Add")}</Text></Pressable>
                  <Pressable accessibilityRole="button" onPress={closeEntry} style={[s.cancelButton, s.grow]}><Text style={s.buttonText}>{t("Cancel")}</Text></Pressable></View>
              </ScrollView>
            </View> : null}
          </KeyboardAvoidingView>
        </SafeAreaView></SafeAreaProvider>
      </Modal>
      {lastRemoval ? <TimedUndoBar
        key={`${removed.length}:${lastRemoval.kind === "item" ? lastRemoval.line.id : lastRemoval.list.id}`}
        message={lastRemoval.kind === "item" ? t("Item removed") : t("List removed")}
        paused={saving || !!error || pendingDraft || !!manage || finishPrompt || !!historyLine}
        onUndo={undoRemoval} onExpire={() => setRemoved([])} /> : null}
      <Modal transparent animationType="fade" visible={!!manage} onRequestClose={() => setManage(null)}>
        <SafeAreaProvider><SafeAreaView style={s.scrim} edges={["top", "bottom"]}><KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.manageWrap}>
          <View style={s.sheet}><ScrollView keyboardShouldPersistTaps="handled">
            {manage === "options" ? <><Text style={s.title}>{t("List options")}</Text>
              <Pressable accessibilityRole="button" onPress={() => { void shareList(true); }} style={s.smallButton}><Text style={s.buttonText}>{t("Copy list")}</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => { void shareList(false); }} style={s.smallButton}><Text style={s.buttonText}>{t("Share list")}</Text></Pressable>
              {!selected?.completed ? <Pressable accessibilityRole="button" onPress={() => { setManage(null); setFinishPrompt(true); }} style={s.smallButton}><Text style={s.buttonText}>{t("Mark completed")}</Text></Pressable> : null}
              <Pressable accessibilityRole="button" onPress={() => { setNameDraft(selected?.title ?? ""); setManage("rename"); }} style={s.smallButton}><Text style={s.buttonText}>{t("Rename list")}</Text></Pressable>
              <Pressable accessibilityRole="button" onPress={() => setManage("delete")} style={s.smallButton}><Text style={s.error}>{t("Delete list")}</Text></Pressable>
            </> : manage === "rename" ? <><Text style={s.title}>{t("Name your list")}</Text>
              <FormField accessibilityLabel={t("List name")} autoFocus value={nameDraft} onChangeText={setNameDraft} placeholder={t("Hallway materials")} placeholderTextColor={Colors.textMuted} style={s.editInput} returnKeyType="done" onSubmitEditing={renameList} />
              {nameIssue ? <Text accessibilityRole="alert" style={s.error}>{t(nameIssue)}</Text> : null}
              <Pressable accessibilityRole="button" disabled={!!nameIssue} onPress={renameList} style={[s.primary, !!nameIssue && s.disabled]}><Text style={s.primaryText}>{t("Save name")}</Text></Pressable>
            </> : manage === "delete" ? <><Text style={s.title}>{t("Delete this list?")}</Text><Text style={s.historyText}>{selected?.title.trim() || t("Untitled list")}</Text><Text style={s.muted}>{t("This removes the list and all its items. You can undo while the countdown bar is visible.")}</Text>
              <Pressable accessibilityRole="button" onPress={removeList} style={s.secondary}><Text style={s.error}>{t("Delete list")}</Text></Pressable>
            </> : null}
            <Pressable accessibilityRole="button" onPress={() => { setManage(null); Keyboard.dismiss(); }} style={s.cancelButton}><Text style={s.buttonText}>{t("Cancel")}</Text></Pressable>
          </ScrollView></View>
        </KeyboardAvoidingView></SafeAreaView></SafeAreaProvider>
      </Modal>
      <Modal transparent animationType="fade" visible={!!historyLine || finishPrompt} onRequestClose={() => { setHistoryId(null); setFinishPrompt(false); }}>
        <SafeAreaProvider><SafeAreaView style={s.scrim} edges={["top", "bottom"]}>
          <View style={s.sheet}><ScrollView keyboardShouldPersistTaps="handled">
            {historyLine ? <><Text style={s.title}>{t("Previous wording")}</Text>
              <Text style={s.muted}>{t("Current: {{text}}", { text: historyLine.text })}</Text>
              {[...historyLine.previous].reverse().map((text, index) => <Text key={index} style={s.historyText}>{text}</Text>)}
              {!selected?.completed ? <Pressable accessibilityRole="button" disabled={!!editing} onPress={() => {
                if (selected) void changeList(selected.id, (list) => ({ ...list, lines: list.lines.map((line) => line.id === historyLine.id ? restoreLine(line) : line) })); setHistoryId(null);
              }} style={s.primary}><Text style={s.primaryText}>{t("Restore previous wording")}</Text></Pressable> : null}
            </> : <><Text style={s.title}>{t("Mark this list completed?")}</Text><Text style={s.muted}>{unchecked ? t("{{count}} materials still unchecked. They will remain in the completed list.", { count: unchecked }) : t("Move this list to Completed? You can reopen it later.")}</Text>
              {error ? <Text style={s.error}>{t("Could not save. Close this dialog and retry saving.")}</Text> : null}
              <Pressable accessibilityRole="button" disabled={saving} onPress={() => { void finish(); }} style={s.primary}><Text style={s.primaryText}>{t("Mark completed")}</Text></Pressable></>}
            <Pressable accessibilityRole="button" onPress={() => { setHistoryId(null); setFinishPrompt(false); }} style={s.cancelButton}><Text style={s.buttonText}>{historyLine ? t("Close") : t("Cancel")}</Text></Pressable>
          </ScrollView></View>
        </SafeAreaView></SafeAreaProvider>
      </Modal>
      {leaveGuard.dialog}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const useLocalStyles = defineStyles(({ colors: Colors }) => ({
  swipeContainer: { borderRadius: Radius.large, overflow: "hidden" },
  swipeAction: { width: 104, alignItems: "center", justifyContent: "center", gap: Space.xxs },
  swipeDelete: { backgroundColor: Colors.keyDanger },
  swipeFinish: { backgroundColor: Colors.successSoft },
  swipeSymbol: { color: Colors.text, fontSize: FontSize.title, fontWeight: "500" },
  swipeLabel: { color: Colors.text, fontSize: FontSize.label, fontWeight: "600" },
  safe: { flex: 1, backgroundColor: Colors.bg },
  entryModalSafe: { flex: 1, backgroundColor: Colors.overlay },
  entryKeyboard: { flex: 1, justifyContent: "flex-end" },
  entrySheet: { width: "100%", maxWidth: Layout.contentWidth, alignSelf: "center" },
  entryContent: { paddingHorizontal: Space.md, paddingBottom: Space.md, gap: Space.sm },
  modalInput: { backgroundColor: Colors.surface2, borderWidth: 1, borderColor: Colors.borderStrong, borderRadius: Radius.control, color: Colors.text, fontSize: FontSize.body, padding: Space.sm, height: 50 },
  noteInput: { height: 96, textAlignVertical: "top" },
  rowIcon: { width: Layout.touchTarget, minHeight: Layout.touchTarget, alignItems: "center", justifyContent: "center" },
  editDot: { position: "absolute", width: 6, height: 6, borderRadius: 3, backgroundColor: Colors.action, top: 11, right: 9 },
  previousPanel: { borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.control, padding: Space.sm, gap: Space.xxs },
  previousText: { color: Colors.text },
  grow: { flex: 1, minWidth: 120 },
  cancelButton: { minHeight: 54, minWidth: 90, paddingHorizontal: 14, marginVertical: 6, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: Colors.border, borderRadius: 14, backgroundColor: Colors.surface2 },
  optionsButton: { width: Layout.touchTarget, minHeight: Layout.touchTarget, alignItems: "center", justifyContent: "center", borderRadius: Radius.control },
  status: { color: Colors.text, fontSize: FontSize.label, minHeight: 28, paddingHorizontal: Space.md, maxWidth: Layout.contentWidth, width: "100%", alignSelf: "center" },
  content: { paddingHorizontal: Space.md, paddingTop: Space.xs, gap: Space.sm, maxWidth: Layout.contentWidth, width: "100%", alignSelf: "center", paddingBottom: Space.xl },
  title: { fontFamily: Fonts.heading, color: Colors.text, letterSpacing: -0.4, fontSize: FontSize.section, fontWeight: "700" },
  muted: { color: Colors.textMuted, fontSize: FontSize.label, lineHeight: 20 },
  error: { color: Colors.error, fontSize: FontSize.label, lineHeight: 20 },
  buttonText: { color: Colors.text, fontSize: FontSize.body, fontWeight: "600" },
  smallButton: { minHeight: 48, minWidth: 48, justifyContent: "center", paddingHorizontal: Space.xs },
  primary: { backgroundColor: Colors.action, minHeight: 54, borderRadius: 14, alignItems: "center", justifyContent: "center", paddingHorizontal: Space.md, paddingVertical: 10, marginVertical: Space.xxs },
  primaryText: { color: Colors.inverseText, fontSize: 17, fontWeight: "600", textAlign: "center" },
  secondary: { minHeight: 50, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.control, backgroundColor: Colors.surface2 },
  disabled: { opacity: 0.4 },
  link: { color: Colors.primary, fontSize: FontSize.body, fontWeight: "600" },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" },
  listCard: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, padding: Space.md, borderRadius: Radius.large, gap: Space.sm },
  cardHeading: { flexDirection: "row", alignItems: "center", gap: Space.sm },
  cardTitle: { flex: 1 },
  listMark: { width: 36, height: 36, borderRadius: Radius.control, backgroundColor: Colors.primarySoft, alignItems: "center", justifyContent: "center" },
  runSummary: { gap: 9 },
  renameIcon: { width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: Radius.round, backgroundColor: Colors.surface },
  countRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  countLabel: { flex: 1, fontSize: 15, color: Colors.textMuted },
  percent: { color: Colors.primary, fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] },
  completedLabel: { color: Colors.success, fontSize: FontSize.label, fontWeight: "600" },
  group: { gap: Space.xxs },
  groupEdit: { minWidth: Layout.touchTarget, minHeight: Layout.touchTarget, justifyContent: "center", alignItems: "flex-end" },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: Colors.border },
  addActions: { gap: Space.xxs },
  addNote: { alignItems: "center", justifyContent: "center", minHeight: Layout.touchTarget },
  paper: { paddingHorizontal: 14, borderRadius: Radius.large, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  empty: {
    paddingVertical: 36, paddingHorizontal: Space.md, gap: Space.xs, alignItems: "center",
    borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface, borderRadius: Radius.large,
  },
  emptyTitle: { color: Colors.text, letterSpacing: -0.35, fontSize: FontSize.subtitle, fontWeight: "700", marginTop: Space.sm, textAlign: "center" },
  emptyText: { color: Colors.textMuted, fontSize: FontSize.label, lineHeight: 20, textAlign: "center" },
  previous: { minHeight: Layout.touchTarget, justifyContent: "center", alignItems: "center" },
  previousLink: { color: Colors.textMuted, fontSize: FontSize.label, fontWeight: "600" },
  name: { fontFamily: Fonts.heading, color: Colors.text, fontSize: FontSize.heading, letterSpacing: -0.9, fontWeight: "700", paddingVertical: 2 },
  renameTarget: { flexDirection: "row", alignItems: "center", minHeight: Layout.touchTarget, gap: Space.sm },
  manageWrap: { width: "100%", alignItems: "center", justifyContent: "center", flex: 1 },
  line: { flexDirection: "row", alignItems: "center", minHeight: 58 },
  checkTarget: { width: Layout.touchTarget, marginLeft: -12, minHeight: Layout.touchTarget, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.6 },
  lineBody: { flex: 1, minWidth: 0 },
  lineTextTarget: { flex: 1, minWidth: Layout.touchTarget, minHeight: Layout.touchTarget, justifyContent: "center", paddingVertical: 10 },
  lineText: { color: Colors.text, fontSize: FontSize.body, lineHeight: 22, fontWeight: "500" },
  doneText: { color: Colors.textMuted, textDecorationLine: "line-through" },
  editInput: { color: Colors.text, backgroundColor: Colors.bg, borderRadius: Radius.control, padding: Space.sm, fontSize: FontSize.body, minHeight: 52, marginVertical: Space.sm },
  actions: { flexDirection: "row", gap: Space.xs, flexWrap: "wrap", alignItems: "center" },
  scrim: { flex: 1, backgroundColor: Colors.overlay, justifyContent: "center", padding: 20 },
  sheet: { backgroundColor: Colors.surface, borderRadius: Radius.large, padding: 20, maxHeight: "85%", width: "100%", maxWidth: Layout.contentWidth, alignSelf: "center" },
  historyText: { color: Colors.text, fontSize: FontSize.body, paddingVertical: 14 },
}));
