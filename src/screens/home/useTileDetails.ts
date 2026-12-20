import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useI18n } from "../../i18n";
import { useBetaAccess } from "../../beta";
import { tools, type ToolId } from "../../toolbox";
import { loadCalcHistory } from "../../utils/storage/calcHistory";
import { loadPanelColorPreferencesForReview } from "../../utils/storage/panelColorPreferences";
import { isPanelPresetValid } from "../../utils/panelColors/presetValidation";
import { BUILT_IN_PANEL_SCHEMES } from "../../utils/panelColors/phase";
import { BENDS } from "../../utils/bending/bending";
import { BENDER_SIZES } from "../../utils/bending/setup";
import { loadMaterialLists } from "../../utils/storage/materialListsStorage";
import { materialListsStore, benderPreferences, loadBenderSetup } from "../../state/preferenceStores";
import { materialListDraft } from "../../state/materialListDraft";
import { getJobSummary } from "../jobBoard/jobSummary";

export type TileInfo = { detail: string; extra?: string; note?: string; progress?: number };
/** Read-only summaries. Don't initialize a tool's editable store before it opens,
 * or let a temporary read failure replace a user's saved data. */
export function useTileDetails() {
  const { t } = useI18n();
  const { restricted, isPro } = useBetaAccess();
  const [data, setData] = useState<Partial<Record<ToolId, TileInfo>>>({});
  useFocusEffect(useCallback(() => {
    let active = true;
    setData({ workpad: { detail: t("Feet & inches") } });
    const show = (id: ToolId, info: TileInfo) => {
      if (active) setData(previous => ({ ...previous, [id]: info }));
    };
    const bender = benderPreferences.getSnapshot();
    (bender.ready ? Promise.resolve(bender.value) : loadBenderSetup()).then(({ bend, drafts, settings }) => {
      const selected = restricted && !isPro && bend !== "stub" && bend !== "offset" ? "stub" : bend;
      const label = BENDS.find(item => item.id === selected)!.title;
      show("bending", {
        detail: selected === "offset" ? t("{{angle}}° offset", { angle: drafts.offset.angle }) : t(label),
        extra: BENDER_SIZES[settings.size].name + " EMT",
      });
    }).catch(() => {});
    loadCalcHistory().then(items => {
      const last = items.reduce<typeof items[number] | undefined>((latest, item) =>
        !latest || item.createdAt > latest.createdAt ? item : latest, undefined);
      if (last?.result) show("workpad", { detail: last.result });
    }).catch(() => {});
    loadPanelColorPreferencesForReview().then(p => {
      const preset = [...BUILT_IN_PANEL_SCHEMES, ...p.customSchemes].find(s => s.id === p.selectedSchemeId);
      if (preset && isPanelPresetValid(preset)) show("panel-colors", { detail: preset.voltageSystem });
    }).catch(() => {});
    const current = materialListsStore.getSnapshot();
    (current.ready ? Promise.resolve(current.value) : loadMaterialLists()).then(lists => {
      const job = getJobSummary(lists, materialListDraft.getSnapshot().selectedId);
      if (job) show("job-board", {
        detail: job.title || t("Jobsite Lists"),
        ...(job.total ? { note: t("{{done}} of {{total}} picked up", { done: job.done, total: job.total }), progress: job.percent } : {}),
      });
    }).catch(() => {});
    return () => { active = false; };
  }, [t, restricted, isPro]));
  return (id: ToolId): TileInfo => data[id] ?? { detail: t(tools[id].detail) };
}
