import { translate, type Language } from "../../i18n/core";
import { useI18n } from "../../i18n";
import { ScreenHeader, ScreenTitle } from "../../components/ScreenHeader";
import { router } from "expo-router";
import { FeedbackPressable as Pressable } from "../../components/FeedbackPressable";
import { BackButton } from "../../components/BackButton";
import { Space } from "../../theme/tokens";
import { useAppTheme } from "../../theme";
import { copyText } from "../../utils/copyText";
import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Keyboard, KeyboardAvoidingView, Modal, Platform, ScrollView, Share, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import {
  createWorkItem,
  dateKeyFromChoice,
  dueChoice,
  jobProgress,
  KIND_ICONS,
  KIND_LABELS,
  localDateKey,
  materialProgress,
  sortWorkItems,
  toggleWorkItem,
  type Job,
  type JobBoardData,
  type MaterialLine,
  type WorkItem,
  type WorkItemKind,
  type WorkItemPriority,
} from "../../utils/jobBoard/jobBoard";
import { loadJobBoard, saveJobBoard } from "../../utils/storage/jobBoardStorage";
import { isStoragePreparing, registerStorageParticipant } from "../../utils/storage/maintenance";
import { formatJobList, formatMaterialRun } from "../../utils/jobBoard/shareList";
import { FIELD_TOO_LONG, validQuantityInput } from "../../utils/jobBoard/materialLists";
import { MAX_SAVED_FIELD_CHARS } from "../../utils/storage/limits";
import { useLeaveGuard } from "../../hooks/useLeaveGuard";
import { ListCheck, ListProgress } from "./ListDetails";
import { progressPercent } from "./jobSummary";
import { useStyles } from "./styles";

type BoardView = "today" | "materials" | "jobs" | "done";
type SaveMode = "immediate" | "draft";

const KINDS: WorkItemKind[] = ["task", "material", "note"];
const TABS: { id: BoardView; label: string }[] = [
  { id: "today", label: "My List" },
  { id: "materials", label: "Materials" },
  { id: "jobs", label: "Jobs" },
];

type DueChoice = "none" | "today" | "tomorrow";

const DUE_LABELS: Record<DueChoice, string> = {
  none: "No date",
  today: "Today",
  tomorrow: "Tomorrow",
};

function pulse(style: "selection" | "success" = "selection") {
  if (style === "success") {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  } else {
    Haptics.selectionAsync().catch(() => {});
  }
}

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function localizedDueLabel(dueOn: string, language: Language): string {
  const choice = dueChoice(dueOn);
  if (choice === "today" || choice === "tomorrow") return translate(DUE_LABELS[choice], {}, language);
  const [year, month, day] = dueOn.split("-").map(Number);
  if (!year || !month || !day) return "";
  const label = new Date(year, month - 1, day).toLocaleDateString(language === "es" ? "es-US" : "en-US", { month: "short", day: "numeric" });
  return dueOn < localDateKey() ? translate("Overdue {{date}}", { date: label }, language) : label;
}

function itemMeta(item: WorkItem, jobs: Job[], language: Language) {
  const job = jobs.find(({ id }) => id === item.jobId)?.name;
  return [job, item.location, item.dueOn ? localizedDueLabel(item.dueOn, language) : null]
    .filter(Boolean)
    .join("  •  ");
}

export default function JobBoardScreen() {
  const styles = useStyles();
  const { t, language } = useI18n();
  const { theme: { colors: Colors } } = useAppTheme();

  const [data, setBoardData] = useState<JobBoardData>({ jobs: [], items: [] });
  const dataRef = useRef(data);
  const saveQueue = useRef(Promise.resolve());
  const unsaved = useRef(false);
  const revision = useRef(0);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [undoAction, setUndoAction] = useState<null | (() => void)>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [materialName, setMaterialName] = useState("");
  const [materialQuantity, setMaterialQuantity] = useState(1);
  const [materialUnit, setMaterialUnit] = useState("ea");
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<BoardView>("today");
  const [quickKind, setQuickKind] = useState<WorkItemKind>("task");
  const [quickTitle, setQuickTitle] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const [draft, setDraft] = useState<WorkItem | null>(null);
  const [draftSaveFailed, setDraftSaveFailed] = useState(false);
  const [checklistText, setChecklistText] = useState("");
  const [materialText, setMaterialText] = useState("");
  const [attachedQuantity, setAttachedQuantity] = useState(1);
  const [attachedUnit, setAttachedUnit] = useState("ea");
  const [materialJobId, setMaterialJobId] = useState<string | null>(null);
  const [newJobName, setNewJobName] = useState("");
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const shareScope = useMemo(() => ({ data, view, materialJobId, selectedJobId, language }),
    [data, view, materialJobId, selectedJobId, language]);
  const [shareResult, setShareResult] = useState<{ scope: typeof shareScope; message: string; error: boolean } | null>(null);
  const leaveGuard = useLeaveGuard(saving || (loaded && !!saveError) || !!quickTitle.trim() || !!materialName.trim() || !!newJobName.trim());
  const noteTooLong = (draft?.notes?.length ?? 0) > MAX_SAVED_FIELD_CHARS;
  const invalidCount = !!draft && (
    (draft.kind === "material" && draft.quantity < 1) ||
    draft.materials.some(line => line.quantity < 1) ||
    (draft.kind !== "material" && !!materialText.trim() && attachedQuantity < 1)
  );
  const canSaveDraft = !!draft?.title.trim() && !saving && !noteTooLong && !invalidCount;

  function reloadBoard() {
    loadJobBoard().then((board) => {
      dataRef.current = board;
      setBoardData(board);
      setSaveError("");
      setLoaded(true);
    }).catch(() => setSaveError("Couldn't load your saved board. Retry to protect your existing work."));
  }
  useEffect(() => {
    reloadBoard();
    return () => { if (toastTimer.current) clearTimeout(toastTimer.current); };
  }, []);
  useEffect(() => {
    const unregister = registerStorageParticipant({
      async settle() { await saveQueue.current; if (unsaved.current) throw new Error("Save your previous Job Board changes before using backups."); },
      reset() { unsaved.current = false; },
    });
    return () => { void saveQueue.current.finally(unregister); };
  }, []);

  function commitBoard(next: JobBoardData | ((current: JobBoardData) => JobBoardData), mode: SaveMode = "immediate"): Promise<boolean> {
    if (!loaded || isStoragePreparing()) return Promise.resolve(false);
    const board = typeof next === "function" ? next(dataRef.current) : next;
    // A failed editor save must stay cancelable. Keep both the board and any
    // earlier board-level Retry intact until this draft is actually stored.
    if (mode === "immediate") {
      unsaved.current = true;
      dataRef.current = board;
      setBoardData(board);
      setSaveError("");
    }
    const version = ++revision.current;
    setSaving(true);
    const result = saveQueue.current.then(async () => {
      try {
        await saveJobBoard(board);
        if (version === revision.current) {
          if (mode === "draft") {
            dataRef.current = board;
            setBoardData(board);
          }
          unsaved.current = false;
          setSaveError("");
        }
        return true;
      } catch {
        if (version === revision.current && mode === "immediate") setSaveError("Changes aren't saved yet. Keep this screen open and retry.");
        return false;
      } finally {
        if (version === revision.current) setSaving(false);
      }
    });
    saveQueue.current = result.then(() => {});
    return result;
  }

  function openItem(item: WorkItem) {
    setDraftSaveFailed(false);
    setChecklistText(""); setMaterialText(""); setAttachedQuantity(1); setAttachedUnit("ea");
    setDraft({ ...item, checklist: [...item.checklist], materials: [...item.materials] });
  }

  const openItems = useMemo(
    () => sortWorkItems(data.items.filter(({ status }) => status === "open")),
    [data.items],
  );
  const doneItems = useMemo(
    () => sortWorkItems(data.items.filter(({ status }) => status === "done")),
    [data.items],
  );
  const todayKey = localDateKey();
  const myDayItems = openItems.filter((item) => !item.dueOn || item.dueOn <= todayKey);
  const laterItems = openItems.filter((item) => !!item.dueOn && item.dueOn > todayKey);
  function flash(message: string) {
    setSavedMessage(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setSavedMessage(""), 2200);
  }

  function addQuickItem() {
    const title = quickTitle.trim();
    if (!title) return;
    const item = createWorkItem(makeId("item"), quickKind, title);
    const saved = commitBoard((current) => ({ ...current, items: [item, ...current.items] }));
    setQuickTitle("");
    Keyboard.dismiss();
    void saved.then(ok => {
      if (!ok) return;
      pulse("success");
      flash(t("{{kind}} added", { kind: t(KIND_LABELS[quickKind]) }));
    });
  }

  function updateItem(next: WorkItem, mode: SaveMode = "immediate") {
    return commitBoard((current) => ({
      ...current,
      items: current.items.map((item) => item.id === next.id ? next : item),
    }), mode);
  }

  function toggleItem(item: WorkItem) {
    pulse(item.status === "open" ? "success" : "selection");
    updateItem(toggleWorkItem(item));
    setUndoAction(() => () => {
      commitBoard((current) => ({ ...current, items: current.items.map((candidate) => candidate.id === item.id
        ? { ...candidate, status: item.status, completedAt: item.completedAt, updatedAt: Date.now() } : candidate) }));
    });
  }

  async function saveDraft() {
    if (!draft || !canSaveDraft) return;
    // Timestamp is captured only in the Save event, never while rendering.
    // eslint-disable-next-line react-hooks/purity
    const nextDraft = { ...draft, title: draft.title.trim(), quantity: draft.quantity || 1, updatedAt: Date.now(),
      checklist: checklistText.trim() ? [...draft.checklist, { id: makeId("check"), label: checklistText.trim(), done: false }] : draft.checklist,
      materials: materialText.trim() && draft.kind !== "material" ? [...draft.materials, { id: makeId("mat"), name: materialText.trim(), quantity: attachedQuantity, unit: attachedUnit, collected: false }] : draft.materials };
    setDraftSaveFailed(false);
    if (!await updateItem(nextDraft, "draft")) {
      setDraftSaveFailed(true);
      return;
    }
    setDraft(null);
    Keyboard.dismiss();
    pulse("success");
    flash(t("Changes saved"));
  }

  function deleteDraft() {
    if (!draft || saving) return;
    const remove = () => {
      const index = dataRef.current.items.findIndex((item) => item.id === draft.id);
      if (index === -1 || isStoragePreparing()) return;
      const removed = dataRef.current.items[index];
      setUndoAction(() => () => {
        commitBoard((current) => {
          if (current.items.some((item) => item.id === removed.id)) return current;
          const items = [...current.items];
          const jobId = current.jobs.some((job) => job.id === removed.jobId) ? removed.jobId : null;
          items.splice(index, 0, { ...removed, jobId });
          return { ...current, items };
        });
      });
      commitBoard((current) => ({
        ...current,
        items: current.items.filter(({ id }) => id !== draft.id),
      }));
      setDraft(null);
      pulse();
      flash(t("Item deleted"));
    };
    if (Platform.OS === "web") {
      if (globalThis.confirm?.(t("Delete this item?"))) remove();
      return;
    }
    Alert.alert(t("Delete this item?"), t("This removes it from your previous board."), [
      { text: t("Cancel"), style: "cancel" },
      { text: t("Delete"), style: "destructive", onPress: remove },
    ]);
  }

  function addJob() {
    const name = newJobName.trim();
    if (!name) return;
    // Timestamp is captured only in the Add job event.
    // eslint-disable-next-line react-hooks/purity
    const job: Job = { id: makeId("job"), name, createdAt: Date.now() };
    const saved = commitBoard((current) => ({ ...current, jobs: [...current.jobs, job] }));
    setNewJobName("");
    Keyboard.dismiss();
    void saved.then(ok => {
      if (!ok) return;
      pulse("success");
      flash(t("Job created"));
    });
  }

  function deleteJob(job: Job) {
    const remove = () => {
      const assignedIds = dataRef.current.items.filter((item) => item.jobId === job.id).map((item) => item.id);
      setUndoAction(() => () => { commitBoard((current) => ({
        jobs: current.jobs.some((candidate) => candidate.id === job.id) ? current.jobs : [...current.jobs, job],
        items: current.items.map((item) => assignedIds.includes(item.id) && item.jobId === null ? { ...item, jobId: job.id } : item),
      })); });
      commitBoard((current) => ({
        jobs: current.jobs.filter(({ id }) => id !== job.id),
        items: current.items.map((item) => item.jobId === job.id ? { ...item, jobId: null } : item),
      }));
      if (selectedJobId === job.id) setSelectedJobId(null);
      if (materialJobId === job.id) setMaterialJobId(null);
      flash(t("Job removed"));
    };
    if (Platform.OS === "web") {
      if (globalThis.confirm?.(t("Remove {{name}}?", { name: job.name }))) remove();
      return;
    }
    Alert.alert(
      t("Remove {{name}}?", { name: job.name }),
      t("Its work items will stay safe in My List."),
      [
        { text: t("Cancel"), style: "cancel" },
        { text: t("Remove"), style: "destructive", onPress: remove },
      ],
    );
  }

  function addChecklistLine() {
    const label = checklistText.trim();
    if (!draft || !label) return;
    setDraft({
      ...draft,
      checklist: [...draft.checklist, { id: makeId("check"), label, done: false }],
    });
    setChecklistText("");
  }

  function addMaterialLine() {
    const name = materialText.trim();
    if (!draft || !name || attachedQuantity < 1) return;
    setDraft({
      ...draft,
      materials: [...draft.materials, { id: makeId("mat"), name, quantity: attachedQuantity, unit: attachedUnit, collected: false }],
    });
    setMaterialText("");
  }

  function toggleNestedMaterial(itemId: string, lineId: string) {
    const previous = dataRef.current.items.find((item) => item.id === itemId)?.materials.find((line) => line.id === lineId)?.collected;
    setUndoAction(() => () => { commitBoard((current) => ({ ...current, items: current.items.map((item) => item.id === itemId
      ? { ...item, materials: item.materials.map((line) => line.id === lineId ? { ...line, collected: previous ?? false } : line) } : item) })); });
    commitBoard((current) => ({
      ...current,
      items: current.items.map((item) => item.id === itemId ? {
        ...item,
        materials: item.materials.map((line) => line.id === lineId
          ? { ...line, collected: !line.collected }
          : line),
        updatedAt: Date.now(),
      } : item),
    }));
    pulse();
  }

  async function exportList(text: string, copy: boolean) {
    const attempt = { scope: shareScope, message: "", error: false };
    setShareResult(attempt);
    function report(message: string, error: boolean) {
      setShareResult(current => current === attempt ? { ...attempt, message, error } : current);
    }
    try {
      if (copy || Platform.OS === "web") {
        const copied = await copyText(text);
        report(copied ? t("List copied") : t("Copy failed"), !copied);
      } else {
        await Share.share({ message: text });
      }
    } catch {
      report(copy || Platform.OS === "web" ? t("Copy failed") : t("Couldn't share the list. Try Copy list instead."), true);
    }
  }
  function shareButtons(text: string) {
    return <View style={styles.choiceRow}>
      <Pressable accessibilityRole="button" onPress={() => { void exportList(text, true); }} style={styles.completedLink}><Text style={styles.completedLinkText}>{t("Copy list")}</Text></Pressable>
      {Platform.OS !== "web" ? <Pressable accessibilityRole="button" onPress={() => { void exportList(text, false); }} style={styles.completedLink}><Text style={styles.completedLinkText}>{t("Share list")}</Text></Pressable> : null}
    </View>;
  }

  function renderWorkList(items: WorkItem[], emptyTitle: string, emptyHint: string) {
    if (!items.length) {
      return (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyIcon}>✓</Text>
          <Text style={styles.emptyTitle}>{emptyTitle}</Text>
          <Text style={styles.emptyHint}>{emptyHint}</Text>
        </View>
      );
    }
    return (
      <View style={styles.itemList}>
        {items.map((item) => (
          <WorkItemRow
            item={item}
            jobs={data.jobs}
            key={item.id}
            onOpen={() => {
              pulse();
              openItem(item);
            }}
            onToggle={() => toggleItem(item)}
          />
        ))}
      </View>
    );
  }

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <ScreenHeader>
        <BackButton accessibilityLabel={t("Back to Jobsite Lists")}
          onPress={() => router.dismissTo("/job-board")} />
        <ScreenTitle>{t("Previous Job Board")}</ScreenTitle>
        <View style={styles.openBadge}>
          <Text style={styles.openBadgeNumber}>{openItems.length}</Text>
          <Text style={styles.openBadgeLabel}>{t("OPEN")}</Text>
        </View>
      </ScreenHeader>

      <View style={styles.boardStatus}>
        {shareResult?.scope === shareScope && shareResult.message
          ? <Text style={shareResult.error ? styles.errorText : styles.sectionHint}>{shareResult.message}</Text> : null}
        {saveError ? <><Text style={styles.errorText}>{t(saveError)}</Text>
          <Pressable accessibilityRole="button" onPress={() => loaded ? void commitBoard(dataRef.current) : reloadBoard()} style={styles.completedLink}><Text style={styles.completedLinkText}>{t("Retry")}</Text></Pressable></>
          : saving ? <Text style={styles.sectionHint}>{t("Saving…")}</Text> : !loaded ? <Text style={styles.sectionHint}>{t("Loading your board…")}</Text> : null}
        {undoAction ? <Pressable accessibilityRole="button" onPress={() => { undoAction(); setUndoAction(null); }} style={styles.completedLink}><Text style={styles.completedLinkText}>{t("Undo last change")}</Text></Pressable> : null}
      </View>
      <View pointerEvents={loaded ? "auto" : "none"} style={styles.tabBar}>
        {TABS.map((tab) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: view === tab.id }}
            key={tab.id}
            onPress={() => {
              pulse();
              setView(tab.id);
            }}
            style={[styles.tab, view === tab.id && styles.tabSelected]}
          >
            <Text style={[styles.tabText, view === tab.id && styles.tabTextSelected]}>{t(tab.label)}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView
        pointerEvents={loaded ? "auto" : "none"}
        bounces={false}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {view === "today" ? (
          <>
            <View style={styles.quickCard}>
              <View style={styles.quickInputRow}>
                <TextInput
                  accessibilityLabel={t("Add {{kind}}", { kind: t(KIND_LABELS[quickKind]).toLocaleLowerCase(language) })}
                  maxLength={MAX_SAVED_FIELD_CHARS}
                  blurOnSubmit={false}
                  onChangeText={setQuickTitle}
                  onSubmitEditing={addQuickItem}
                  placeholder={t(quickPlaceholder(quickKind))}
                  placeholderTextColor={Colors.textMuted}
                  returnKeyType="done"
                  style={styles.quickInput}
                  value={quickTitle}
                />
                <Pressable
                  accessibilityLabel={t("Add to Previous Job Board")}
                  accessibilityRole="button"
                  disabled={!loaded || !quickTitle.trim()}
                  onPress={addQuickItem}
                  style={({ pressed }) => [
                    styles.addButton,
                    !quickTitle.trim() && styles.addButtonDisabled,
                    pressed && styles.pressed,
                  ]}
                >
                    <Text style={styles.addButtonText}>{t("Add")}</Text>
                </Pressable>
              </View>
              <View style={styles.kindRow}>
                {KINDS.map((kind) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: quickKind === kind }}
                    key={kind}
                    onPress={() => {
                      pulse();
                      setQuickKind(kind);
                    }}
                    style={[styles.kindChip, quickKind === kind && styles.kindChipSelected]}
                  >
                    <Text style={[styles.kindIcon, quickKind === kind && styles.kindTextSelected]}>{KIND_ICONS[kind]}</Text>
                    <Text style={[styles.kindText, quickKind === kind && styles.kindTextSelected]}>{t(KIND_LABELS[kind])}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.sectionRow}>
              <View>
                <Text style={styles.sectionTitle}>{t("My List")}</Text>
              </View>
              <Text style={styles.sectionCount}>{t("{{count}} open", { count: myDayItems.length })}</Text>
            </View>
            {renderWorkList(myDayItems, t("Start with one thing."), t("Try “Get ¾-inch couplings” or “Label panel L2.”"))}
            {laterItems.length ? (
              <>
                <View style={styles.sectionRow}>
                  <View>
                    <Text style={styles.sectionTitle}>{t("Later")}</Text>
                  </View>
                  <Text style={styles.sectionCount}>{laterItems.length}</Text>
                </View>
                {renderWorkList(laterItems, t("Nothing scheduled later."), t("Tomorrow’s work will show here."))}
              </>
            ) : null}
            {openItems.length ? shareButtons(formatJobList(t("My List"), openItems, language)) : null}
            <Pressable accessibilityRole="button" onPress={() => setView("done")} style={styles.completedLink}>
              <Text style={styles.completedLinkText}>{t("Completed ({{count}})", { count: doneItems.length })} ›</Text>
            </Pressable>
          </>
        ) : null}

        {view === "materials" ? (
          <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}><View style={styles.jobChipRow}>
            <ChoiceButton label={t("All jobs")} selected={materialJobId === null} onPress={() => setMaterialJobId(null)} />
            {data.jobs.map((job) => <ChoiceButton key={job.id} label={job.name} selected={materialJobId === job.id} onPress={() => setMaterialJobId(job.id)} />)}
          </View></ScrollView>
          <View style={styles.quickCard}>
            <TextInput accessibilityLabel={t("Material name")} maxLength={MAX_SAVED_FIELD_CHARS} placeholder={t("Material to pick up")} placeholderTextColor={Colors.textMuted}
              style={styles.quickInput} value={materialName} onChangeText={setMaterialName} />
            <View style={styles.quickInputRow}>
              <View style={{ flex: 1 }}><QuantityPicker quantity={materialQuantity} unit={materialUnit} onChange={(quantity, unit) => { setMaterialQuantity(quantity); setMaterialUnit(unit); }} /></View>
              <Pressable accessibilityRole="button" disabled={!materialName.trim() || Number(materialQuantity) < 1}
                onPress={() => {
                  const item = { ...createWorkItem(makeId("item"), "material", materialName.trim()), quantity: Number(materialQuantity), unit: materialUnit, jobId: materialJobId };
                  commitBoard((current) => ({ ...current, items: [item, ...current.items] }));
                  setMaterialName(""); Keyboard.dismiss();
                }} style={[styles.addButton, (!materialName.trim() || Number(materialQuantity) < 1) && styles.addButtonDisabled]}>
                <Text style={styles.addButtonText}>{t("Add")}</Text>
              </Pressable>
            </View>
          </View>
          {shareButtons(formatMaterialRun(t("{{job}} — material run", { job: data.jobs.find((job) => job.id === materialJobId)?.name ?? t("All jobs") }), data.items.filter((item) => !materialJobId || item.jobId === materialJobId), language))}
          <MaterialsView
            data={{ jobs: data.jobs, items: data.items.filter((item) => !materialJobId || item.jobId === materialJobId) }}
            onOpen={openItem}
            onToggleItem={toggleItem}
            onToggleNested={toggleNestedMaterial}
          />
          </>
        ) : null}

        {view === "jobs" ? (
          <>
            <View style={styles.jobCreateCard}>
              <View style={styles.jobCreateCopy}>
                <Text style={styles.sectionTitle}>{t("Jobs")}</Text>
              </View>
              <View style={styles.jobInputRow}>
                <TextInput
                  accessibilityLabel={t("New job name")}
                  maxLength={MAX_SAVED_FIELD_CHARS}
                  onChangeText={setNewJobName}
                  onSubmitEditing={addJob}
                  placeholder={t("Job or project name")}
                  placeholderTextColor={Colors.textMuted}
                  returnKeyType="done"
                  style={styles.jobInput}
                  value={newJobName}
                />
                <Pressable
                  disabled={!newJobName.trim()}
                  onPress={addJob}
                  style={[styles.jobAddButton, !newJobName.trim() && styles.addButtonDisabled]}
                >
                  <Text style={styles.jobAddText}>{t("Add job")}</Text>
                </Pressable>
              </View>
            </View>
            {data.jobs.length ? (
              <View style={styles.jobList}>
                {data.jobs.map((job) => {
                  const progress = jobProgress(job.id, data.items);
                  const selected = selectedJobId === job.id;
                  return (
                    <View key={job.id}>
                      <Pressable
                        onPress={() => {
                          pulse();
                          setSelectedJobId(selected ? null : job.id);
                        }}
                        style={({ pressed }) => [styles.jobCard, selected && styles.jobCardSelected, pressed && styles.pressed]}
                      >
                        <View style={styles.jobMark}><Text style={styles.jobMarkText}>J</Text></View>
                        <View style={styles.jobCardCopy}>
                          <Text style={styles.jobName}>{job.name}</Text>
                          <Text style={styles.jobMeta}>{t("{{open}} open  •  {{done}} done", { open: progress.open, done: progress.complete })}</Text>
                        </View>
                        <Text style={styles.itemArrow}>{selected ? "⌃" : "⌄"}</Text>
                      </Pressable>
                      {selected ? (
                        <View style={styles.jobExpanded}>
                          <JobQuickAdd key={job.id} onAdd={(kind, title, quantity, unit) => {
                            const item = { ...createWorkItem(makeId("item"), kind, title), jobId: job.id, quantity, unit };
                            commitBoard((current) => ({ ...current, items: [item, ...current.items] }));
                          }} />
                          {shareButtons(formatJobList(job.name, data.items.filter((item) => item.jobId === job.id), language))}
                          <Pressable accessibilityRole="button" onPress={() => { setMaterialJobId(job.id); setView("materials"); }} style={styles.completedLink}><Text style={styles.completedLinkText}>{t("View materials for this job ›")}</Text></Pressable>
                          {renderWorkList(
                            sortWorkItems(data.items.filter((item) => item.jobId === job.id)),
                            t("No work here yet."),
                            t("Add the first task, note, or material above."),
                          )}
                          <Pressable onPress={() => deleteJob(job)} style={styles.removeJobButton}>
                            <Text style={styles.removeJobText}>{t("Remove job")}</Text>
                          </Pressable>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyIcon}>J</Text>
                <Text style={styles.emptyTitle}>{t("No jobs yet.")}</Text>
                <Text style={styles.emptyHint}>{t("Try “School project” or “Second-floor punch.”")}</Text>
              </View>
            )}
          </>
        ) : null}

        {view === "done" ? (
          <>
            <Pressable accessibilityRole="button" onPress={() => setView("today")} style={styles.completedLink}>
              <Text style={styles.completedLinkText}>{t("← Back to My List")}</Text>
            </Pressable>
            <View style={styles.doneHero}>
              <Text style={styles.doneNumber}>{doneItems.length}</Text>
              <View style={styles.doneCopy}>
                <Text style={styles.sectionTitle}>{t("Finished")}</Text>
                <Text style={styles.sectionHint}>{t("Tap the check to put something back")}</Text>
              </View>
            </View>
            {renderWorkList(doneItems, t("Nothing finished yet."), t("Completed work will collect here."))}
          </>
        ) : null}
      </ScrollView>

      {savedMessage ? (
        <View pointerEvents="none" style={styles.toast}>
          <Text style={styles.toastCheck}>✓</Text>
          <Text style={styles.toastText}>{savedMessage}</Text>
        </View>
      ) : null}

      <Modal animationType="slide" onRequestClose={() => { if (!saving) setDraft(null); }} transparent visible={!!draft}>
        <SafeAreaProvider>
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.modalSafe}>
            <View style={styles.modalScrim} />
            {draft ? (
              <SafeAreaView key={draft.id} edges={["top", "bottom"]} style={styles.sheet}>
                <View style={styles.sheetHandle} />
                <View style={styles.sheetHeader}>
                  <View>
                    <Text style={styles.sheetEyebrow}>{t(KIND_LABELS[draft.kind === "punch" ? "task" : draft.kind]).toLocaleUpperCase(language)}</Text>
                    <Text style={styles.sheetTitle}>{t("Edit item")}</Text>
                  </View>
                  <Pressable disabled={saving} onPress={() => setDraft(null)} style={styles.completedLink}><Text style={styles.completedLinkText}>{t("Cancel")}</Text></Pressable>
                  <Pressable disabled={!canSaveDraft} onPress={saveDraft} style={[styles.doneButton, !canSaveDraft && styles.addButtonDisabled]}>
                    <Text style={styles.doneButtonText}>{saving ? t("Saving…") : t("Save")}</Text>
                  </Pressable>
                </View>
                {draftSaveFailed ? <Text style={styles.errorText}>{t("Changes aren't saved yet. Keep this screen open and retry.")} {t("Tap Save to retry.")}</Text> : null}
                {noteTooLong ? <Text accessibilityRole="alert" style={styles.errorText}>{t(FIELD_TOO_LONG)}</Text> : null}
                {invalidCount ? <Text accessibilityRole="alert" style={styles.errorText}>{t("Use 1 to 99999 whole units.")}</Text> : null}
                <ScrollView pointerEvents={saving ? "none" : "auto"} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                  <TextInput
                    accessibilityLabel={t("Work item title")}
                    maxLength={MAX_SAVED_FIELD_CHARS}
                    multiline
                    onChangeText={(title) => setDraft({ ...draft, title })}
                    placeholder={t("What needs doing?")}
                    placeholderTextColor={Colors.textMuted}
                    style={styles.titleInput}
                    value={draft.title}
                  />

                  <Text style={styles.fieldLabel}>{t("TYPE")}</Text>
                  <View style={styles.kindRow}>
                    {KINDS.map((kind) => (
                      <Pressable
                        key={kind}
                        onPress={() => setDraft({ ...draft, kind })}
                        style={[styles.kindChip, (draft.kind === kind || (draft.kind === "punch" && kind === "task")) && styles.kindChipSelected]}
                      >
                        <Text style={[styles.kindText, (draft.kind === kind || (draft.kind === "punch" && kind === "task")) && styles.kindTextSelected]}>{t(KIND_LABELS[kind])}</Text>
                      </Pressable>
                    ))}
                  </View>

                  {draft.kind === "material" ? (
                    <QuantityPicker quantity={draft.quantity} unit={draft.unit} onChange={(quantity, unit) => setDraft({ ...draft, quantity, unit })} />
                  ) : null}

                  <Text style={styles.fieldLabel}>{t("LIST")}</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={styles.jobChipRow}>
                      <Pressable
                        onPress={() => setDraft({ ...draft, jobId: null })}
                        style={[styles.choiceChip, draft.jobId === null && styles.choiceChipSelected]}
                      >
                        <Text style={[styles.choiceText, draft.jobId === null && styles.choiceTextSelected]}>{t("My List")}</Text>
                      </Pressable>
                      {data.jobs.map((job) => (
                        <Pressable
                          key={job.id}
                          onPress={() => setDraft({ ...draft, jobId: job.id })}
                          style={[styles.choiceChip, draft.jobId === job.id && styles.choiceChipSelected]}
                        >
                          <Text style={[styles.choiceText, draft.jobId === job.id && styles.choiceTextSelected]}>{job.name}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>

                  <DetailSection title={t("Location")} summary={draft.location}>
                      <Text style={styles.fieldLabel}>{t("LOCATION")}</Text>
                      <TextInput
                        onChangeText={(location) => setDraft({ ...draft, location })}
                        maxLength={MAX_SAVED_FIELD_CHARS}
                        placeholder={t("Floor, room, panel or area")}
                        placeholderTextColor={Colors.textMuted}
                        style={styles.fieldInput}
                        value={draft.location}
                      />

                  </DetailSection>
                  <DetailSection title={t("Timing & priority")} summary={[draft.dueOn ? localizedDueLabel(draft.dueOn, language) : "", draft.priority === "high" ? t("High priority") : ""].filter(Boolean).join(" · ")}>
                      <Text style={styles.fieldLabel}>{t("WHEN")}</Text>
                      <View style={styles.choiceRow}>
                        {(["today", "tomorrow", "none"] as DueChoice[]).map((due) => (
                          <ChoiceButton
                            key={due}
                            label={t(DUE_LABELS[due])}
                            onPress={() => setDraft({ ...draft, dueOn: dateKeyFromChoice(due) })}
                            selected={dueChoice(draft.dueOn) === due}
                          />
                        ))}
                      </View>

                      <Text style={styles.fieldLabel}>{t("TIME ESTIMATE")}</Text>
                      <View style={styles.choiceRow}>
                        {([15, 30, 60, 120] as const).map((minutes) => (
                          <ChoiceButton
                            key={minutes}
                            label={minutes < 60 ? `${minutes}m` : `${minutes / 60}h`}
                            onPress={() => setDraft({
                              ...draft,
                              estimateMinutes: draft.estimateMinutes === minutes ? null : minutes,
                            })}
                            selected={draft.estimateMinutes === minutes}
                          />
                        ))}
                      </View>

                      <Text style={styles.fieldLabel}>{t("PRIORITY")}</Text>
                      <View style={styles.choiceRow}>
                        {(["low", "normal", "high"] as WorkItemPriority[]).map((priority) => (
                          <ChoiceButton
                            key={priority}
                            label={t(priority[0].toUpperCase() + priority.slice(1))}
                            onPress={() => setDraft({ ...draft, priority })}
                            selected={draft.priority === priority}
                          />
                        ))}
                      </View>

                  </DetailSection>
                  <DetailSection title={t("Waiting on")} summary={draft.waitingOn}>
                    <TextInput accessibilityLabel={t("Waiting on")} maxLength={MAX_SAVED_FIELD_CHARS} placeholder={t("Devices, access, another trade…")} placeholderTextColor={Colors.textMuted}
                      style={styles.fieldInput} value={draft.waitingOn ?? ""} onChangeText={(waitingOn) => setDraft({ ...draft, waitingOn })} />
                    {draft.waitingOn ? <Pressable accessibilityRole="button" onPress={() => setDraft({ ...draft, waitingOn: "" })} style={styles.completedLink}><Text style={styles.completedLinkText}>{t("Clear — ready to continue")}</Text></Pressable> : null}
                  </DetailSection>
                  <DetailSection title={t("Notes")} summary={draft.notes}>
                      <Text style={styles.fieldLabel}>{t("NOTES")}</Text>
                      <TextInput
                        multiline
                        onChangeText={(notes) => setDraft({ ...draft, notes })}
                        placeholder={t("Measurements, instructions, or what to watch for")}
                        placeholderTextColor={Colors.textMuted}
                        style={[styles.fieldInput, styles.notesInput]}
                        textAlignVertical="top"
                        value={draft.notes}
                      />

                  </DetailSection>
                  <DetailSection title={t("Steps")} summary={draft.checklist.length ? t("{{done}}/{{total}} complete", { done: draft.checklist.filter((line) => line.done).length, total: draft.checklist.length }) : ""}>
                      <Text style={styles.fieldLabel}>{t("CHECKLIST")}</Text>
                      {draft.checklist.map((line) => (
                        <Pressable
                          accessibilityRole="checkbox" accessibilityLabel={line.label}
                          aria-checked={line.done} accessibilityState={{ checked: line.done }}
                          key={line.id}
                          onPress={() => setDraft({
                            ...draft,
                            checklist: draft.checklist.map((candidate) => candidate.id === line.id
                              ? { ...candidate, done: !candidate.done }
                              : candidate),
                          })}
                          style={styles.subLine}
                        >
                          <ListCheck checked={line.done} />
                          <Text style={[styles.subLineText, line.done && styles.subLineTextDone]}>{line.label}</Text>
                        </Pressable>
                      ))}
                      <InlineAdd
                        buttonLabel={t("Add step")}
                        onAdd={addChecklistLine}
                        onChange={setChecklistText}
                        placeholder={t("Add a step")}
                        value={checklistText}
                      />

                  </DetailSection>
                      {draft.kind !== "material" ? (
                        <DetailSection title={t("Materials")} summary={draft.materials.length ? t("{{count}} on the list", { count: draft.materials.length }) : ""}>
                          <Text style={styles.fieldLabel}>{t("MATERIALS NEEDED")}</Text>
                          {draft.materials.map((line) => (
                            <View key={line.id}>
                            <Pressable
                              accessibilityRole="checkbox" accessibilityLabel={line.name}
                              aria-checked={line.collected} accessibilityState={{ checked: line.collected }}
                              key={line.id}
                              onPress={() => setDraft({
                                ...draft,
                                materials: draft.materials.map((candidate) => candidate.id === line.id
                                  ? { ...candidate, collected: !candidate.collected }
                                  : candidate),
                              })}
                              style={styles.subLine}
                            >
                              <ListCheck checked={line.collected} />
                              <Text style={[styles.subLineText, line.collected && styles.subLineTextDone]}>{line.name}</Text>
                            </Pressable>
                            <QuantityPicker quantity={line.quantity} unit={line.unit} onChange={(quantity, unit) => setDraft({ ...draft, materials: draft.materials.map((candidate) => candidate.id === line.id ? { ...candidate, quantity, unit } : candidate) })} />
                            </View>
                          ))}
                          <QuantityPicker quantity={attachedQuantity} unit={attachedUnit} onChange={(quantity, unit) => { setAttachedQuantity(quantity); setAttachedUnit(unit); }} />
                          <InlineAdd
                            buttonLabel={t("Add material")}
                            disabled={attachedQuantity < 1}
                            onAdd={addMaterialLine}
                            onChange={setMaterialText}
                            placeholder={t("Couplings, wire, straps…")}
                            value={materialText}
                          />
                        </DetailSection>
                      ) : null}

                  <Pressable disabled={saving} onPress={deleteDraft} style={styles.deleteButton}>
                    <Text style={styles.deleteButtonText}>{t("Delete item")}</Text>
                  </Pressable>
                </ScrollView>
              </SafeAreaView>
            ) : null}
          </KeyboardAvoidingView>
        </SafeAreaProvider>
      </Modal>
      {leaveGuard.dialog}
    </SafeAreaView>
  );
}

function QuantityPicker({ quantity, unit, onChange }: { quantity: number; unit: string; onChange: (quantity: number, unit: string) => void }) {
  const styles = useStyles();
  const { t } = useI18n();

  const [text, setText] = useState(String(quantity));
  const valid = validQuantityInput(text, "board");
  return <View style={{ gap: 6, marginVertical: Space.xs }}>
    <View style={styles.choiceRow}>
      <Pressable accessibilityRole="button" accessibilityLabel={t("Decrease quantity")} disabled={!valid || quantity <= 1} onPress={() => { const next = quantity - 1; setText(String(next)); onChange(next, unit); }} style={styles.stepperButton}><Text style={styles.stepperText}>−</Text></Pressable>
      <TextInput accessibilityLabel={t("Quantity")} keyboardType="number-pad" selectTextOnFocus style={styles.quantityInput} value={text}
        onChangeText={(value) => { setText(value); onChange(validQuantityInput(value, "board") ? Number(value) : 0, unit); }} />
      <Pressable accessibilityRole="button" accessibilityLabel={t("Increase quantity")} disabled={!valid || quantity >= 99999} onPress={() => { const next = quantity + 1; setText(String(next)); onChange(next, unit); }} style={styles.stepperButton}><Text style={styles.stepperText}>+</Text></Pressable>
    </View>
    {!valid ? <Text accessibilityRole="alert" style={styles.errorText}>{t("Use 1 to 99999 whole units.")}</Text> : null}
    <View style={styles.choiceRow}>{Array.from(new Set(["ea", "ft", "box", unit])).map((choice) => <ChoiceButton key={choice} label={choice} selected={unit === choice} onPress={() => onChange(quantity, choice)} />)}</View>
  </View>;
}

function JobQuickAdd({ onAdd }: { onAdd: (kind: WorkItemKind, title: string, quantity: number, unit: string) => void }) {
  const styles = useStyles();
  const { t } = useI18n();
  const { theme: { colors: Colors } } = useAppTheme();

  const [kind, setKind] = useState<WorkItemKind>("task");
  const [title, setTitle] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState("ea");
  const canAdd = !!title.trim() && (kind !== "material" || quantity > 0);
  return <View style={styles.quickCard}>
    <View style={styles.quickInputRow}><TextInput accessibilityLabel={t("Add to this job")} maxLength={MAX_SAVED_FIELD_CHARS} placeholder={t("Add to this job…")} placeholderTextColor={Colors.textMuted} value={title} onChangeText={setTitle} style={styles.quickInput} />
      <Pressable accessibilityRole="button" disabled={!canAdd} onPress={() => { onAdd(kind, title.trim(), quantity || 1, unit); setTitle(""); Keyboard.dismiss(); }} style={[styles.addButton, !canAdd && styles.addButtonDisabled]}><Text style={styles.addButtonText}>{t("Add")}</Text></Pressable></View>
    <View style={styles.kindRow}>{KINDS.map((choice) => <ChoiceButton key={choice} label={t(KIND_LABELS[choice])} selected={kind === choice} onPress={() => setKind(choice)} />)}</View>
    {kind === "material" ? <QuantityPicker quantity={quantity} unit={unit} onChange={(next, nextUnit) => { setQuantity(next); setUnit(nextUnit); }} /> : null}
  </View>;
}

function DetailSection({ title, summary, children }: { title: string; summary?: string; children: React.ReactNode }) {
  const styles = useStyles();


  const [open, setOpen] = useState(false);
  return <View>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={styles.detailsToggle}>
      <View style={{ flex: 1 }}><Text style={styles.detailsToggleTitle}>{title}</Text>
        {summary ? <Text numberOfLines={1} style={styles.detailsToggleHint}>{summary}</Text> : null}</View>
      <Text style={styles.detailsToggleArrow}>{open ? "−" : "+"}</Text>
    </Pressable>
    {open ? <View style={styles.detailsWrap}>{children}</View> : null}
  </View>;
}

function quickPlaceholder(kind: WorkItemKind) {
  if (kind === "material") return "What needs picked up?";
  if (kind === "punch") return "What needs fixed?";
  if (kind === "note") return "Write it down…";
  return "What do you need to remember?";
}

function WorkItemRow({
  item,
  jobs,
  onOpen,
  onToggle,
}: {
  item: WorkItem;
  jobs: Job[];
  onOpen: () => void;
  onToggle: () => void;
}) {
  const styles = useStyles();
  const { t, language } = useI18n();

  const remaining = item.materials.filter((line) => !line.collected).length;
  const metadata = [item.kind === "note" ? t("Note") : null, itemMeta(item, jobs, language),
    item.status === "open" && item.waitingOn ? t("Waiting on: {{text}}", { text: item.waitingOn }) : null,
    item.status === "open" && remaining ? t("Materials needed: {{count}}", { count: remaining }) : null,
    item.checklist.length ? t("{{done}} of {{total}} steps complete", { done: item.checklist.filter((step) => step.done).length, total: item.checklist.length }) : null].filter(Boolean).join("  •  ");
  return (
    <View style={[styles.itemCard, item.priority === "high" && styles.itemCardHigh]}>
      <Pressable accessibilityRole="checkbox" aria-checked={item.status === "done"} accessibilityState={{ checked: item.status === "done" }}
        accessibilityLabel={item.status === "open" ? t("Mark complete") : t("Restore item")} onPress={onToggle} style={styles.checkButton}>
        <ListCheck checked={item.status === "done"} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t("Open {{text}}", { text: item.title })} onPress={onOpen} style={styles.itemMain}>
        <View style={styles.itemTitleRow}>
          <Text numberOfLines={2} style={[styles.itemTitle, item.status === "done" && styles.itemTitleDone]}>{item.title}</Text>
          {item.kind === "material" && item.quantity > 1 ? <Text style={styles.quantityPill}>{item.quantity} {item.unit}</Text> : null}
        </View>
        {metadata ? <Text numberOfLines={2} style={styles.itemMeta}>{metadata}</Text> : null}
      </Pressable>
    </View>
  );
}

function MaterialsView({
  data,
  onOpen,
  onToggleItem,
  onToggleNested,
}: {
  data: JobBoardData;
  onOpen: (item: WorkItem) => void;
  onToggleItem: (item: WorkItem) => void;
  onToggleNested: (itemId: string, lineId: string) => void;
}) {
  const styles = useStyles();
  const { t, language } = useI18n();

  const progress = materialProgress(data.items);
  const standalone = data.items.filter(({ kind }) => kind === "material");
  const nested = data.items.flatMap((item) => item.materials.map((line) => ({ item, line })));
  return (
    <>
      <View style={styles.materialHero}>
        <View style={styles.materialRing}>
          <Text style={styles.materialNumber}>{progress.remaining}</Text>
          <Text style={styles.materialRingLabel}>{t("TO GET")}</Text>
        </View>
        <View style={styles.materialHeroCopy}>
          <Text style={styles.sectionTitle}>{t("Material run")}</Text>
          <Text style={styles.sectionHint}>{t("{{collected}} collected  •  {{total}} total", { collected: progress.collected, total: progress.total })}</Text>
          {progress.total > 0 ? <ListProgress percent={progressPercent(progress.collected, progress.total)} /> : null}
        </View>
      </View>
      {progress.total ? (
        <View style={styles.materialList}>
          {[false, true].map((collected) => {
            const count = standalone.filter((item) => (item.status === "done") === collected).length + nested.filter(({ line }) => line.collected === collected).length;
            return count ? <View key={String(collected)} style={styles.materialList}>
              <Text style={styles.sectionTitle}>{collected ? t("Collected") : t("To get")}</Text>
          {standalone.filter((item) => (item.status === "done") === collected).map((item) => (
            <View key={item.id} style={styles.materialRow}>
              <Pressable accessibilityRole="checkbox" aria-checked={item.status === "done"} accessibilityState={{ checked: item.status === "done" }}
                accessibilityLabel={t("Collected: {{text}}", { text: item.title })} onPress={() => onToggleItem(item)} style={styles.checkButton}>
                <ListCheck checked={item.status === "done"} />
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={t("Open {{text}}", { text: item.title })}
                onPress={() => onOpen(item)} style={styles.materialRowMain}>
                <Text style={[styles.materialName, item.status === "done" && styles.itemTitleDone]}>{item.title}</Text>
                <Text style={styles.materialSource}>{item.quantity} {item.unit}  •  {itemMeta(item, data.jobs, language)}</Text>
              </Pressable>
            </View>
          ))}
          {nested.filter(({ line }) => line.collected === collected).map(({ item, line }) => (
            <MaterialRow key={`${item.id}-${line.id}`} item={item} line={line} jobs={data.jobs} onToggle={() => onToggleNested(item.id, line.id)} />
          ))}
            </View> : null;
          })}
        </View>
      ) : (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyIcon}>□</Text>
          <Text style={styles.emptyTitle}>{t("No materials on the list.")}</Text>
          <Text style={styles.emptyHint}>{t("Add a material above—for example, 10 couplings.")}</Text>
        </View>
      )}
    </>
  );
}

function MaterialRow({ item, line, jobs, onToggle }: { item: WorkItem; line: MaterialLine; jobs: Job[]; onToggle: () => void }) {
  const styles = useStyles();
  const { t, language } = useI18n();

  return (
    <View style={styles.materialRow}>
      <Pressable accessibilityRole="checkbox" aria-checked={line.collected} accessibilityState={{ checked: line.collected }}
        accessibilityLabel={t("Collected: {{text}}", { text: line.name })} onPress={onToggle} style={styles.checkButton}>
        <ListCheck checked={line.collected} />
      </Pressable>
      <View style={styles.materialRowMain}>
        <Text style={[styles.materialName, line.collected && styles.itemTitleDone]}>{line.name}</Text>
        <Text style={styles.materialSource}>{line.quantity} {line.unit}  •  {t("For: {{text}}", { text: item.title })}  •  {itemMeta(item, jobs, language)}</Text>
      </View>
    </View>
  );
}

function ChoiceButton({ label, onPress, selected }: { label: string; onPress: () => void; selected: boolean }) {
  const styles = useStyles();


  return (
    <Pressable onPress={onPress} style={[styles.choiceButton, selected && styles.choiceButtonSelected]}>
      <Text style={[styles.choiceButtonText, selected && styles.choiceTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function InlineAdd({
  buttonLabel,
  disabled = false,
  onAdd,
  onChange,
  placeholder,
  value,
}: {
  buttonLabel: string;
  disabled?: boolean;
  onAdd: () => void;
  onChange: (value: string) => void;
  placeholder: string;
  value: string;
}) {
  const styles = useStyles();

  const { theme: { colors: Colors } } = useAppTheme();

  return (
    <View style={styles.inlineAdd}>
      <TextInput
        maxLength={MAX_SAVED_FIELD_CHARS}
        onChangeText={onChange}
        onSubmitEditing={onAdd}
        placeholder={placeholder}
        placeholderTextColor={Colors.textMuted}
        returnKeyType="done"
        style={styles.inlineAddInput}
        value={value}
      />
      <Pressable disabled={disabled || !value.trim()} onPress={onAdd} style={[styles.inlineAddButton, (disabled || !value.trim()) && styles.addButtonDisabled]}>
        <Text style={styles.inlineAddText}>＋ {buttonLabel}</Text>
      </Pressable>
    </View>
  );
}
