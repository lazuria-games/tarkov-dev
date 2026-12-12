import { useCallback, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";

import useMapsData from "../../features/maps/index.js";
import useQuestsData from "../../features/quests/index.js";
import type { LabelNoun } from "../labels/LabelChips";
import ManageLabelsDialog from "../labels/ManageLabelsDialog";
import Section from "../shell/Section";
import type { DesktopDispatch, DesktopRootState } from "../store";
import { selectTrackerView } from "../tracker/selectors";
import { questGroupCreated, questGroupDeleted, questGroupRenamed } from "../tracker/trackerSlice";
import { questViewChanged } from "../views/viewsSlice";
import { questFilterOptions, questSections, validQuestView } from "./quest-list";
import { mapIndex } from "./quest-maps";
import QuestFilters from "./QuestFilters";
import QuestRow, { type PageQuest } from "./QuestRow";
import "./quests.css";

const GROUP_NOUN: LabelNoun = { one: "group", many: "groups" };
const QUEST_NOUN: LabelNoun = { one: "quest", many: "quests" };

export default function QuestsPage() {
    const dispatch = useDispatch<DesktopDispatch>();
    const { data: quests } = useQuestsData() as { data: PageQuest[] };
    const { data: maps } = useMapsData() as { data: { id: string; name: string; normalizedName: string }[] };
    const trackerView = useSelector(selectTrackerView);
    const data = useSelector((root: DesktopRootState) => root.tracker.data);
    const savedView = useSelector((root: DesktopRootState) => root.views.data.quests);
    const [search, setSearch] = useState("");
    const [managing, setManaging] = useState(false);

    const mapLookup = useMemo(() => mapIndex(maps ?? []), [maps]);
    const options = useMemo(
        () => questFilterOptions(quests, data.faction, mapLookup),
        [quests, data.faction, mapLookup],
    );
    // A filter on something that is gone counts as "All"; the saved choice stays as it was.
    const view = useMemo(() => validQuestView(savedView, options, data.groups), [savedView, options, data.groups]);
    const sections = useMemo(
        () =>
            questSections(quests, {
                statuses: trackerView.statuses,
                faction: data.faction,
                view,
                search,
                tracked: data.tracked,
                groups: data.groups,
                maps: mapLookup,
            }),
        [quests, trackerView.statuses, data.faction, view, search, data.tracked, data.groups, mapLookup],
    );
    const byId = useMemo(() => new Map(quests.map((quest) => [quest.id, quest])), [quests]);
    const tracked = useMemo(() => new Set(data.tracked), [data.tracked]);
    const collapsed = useMemo(() => new Set(savedView.collapsed), [savedView.collapsed]);

    const onView = useCallback(
        (change: Parameters<typeof questViewChanged>[0]) => dispatch(questViewChanged(change)),
        [dispatch],
    );
    const toggleSection = (key: string) =>
        onView({
            collapsed: collapsed.has(key)
                ? savedView.collapsed.filter((k) => k !== key)
                : [...savedView.collapsed, key],
        });
    const noHistory = data.events.length === 0 && Object.keys(data.marks).length === 0 && data.imported === null;

    return (
        <div className="desktop-quests">
            {noHistory && (
                <div className="desktop-quests-hint">
                    No quest history yet. Play with the app open, or import Quest Viewer progress in Settings.
                </div>
            )}
            <QuestFilters
                view={view}
                maps={options.maps}
                traders={options.traders}
                groups={data.groups}
                search={search}
                onView={onView}
                onSearch={setSearch}
                onManage={() => setManaging(true)}
            />
            {sections.length === 0 && <div className="desktop-quests-hint">No quests match.</div>}
            {sections.map((section) => (
                <Section
                    key={section.key}
                    title={section.title}
                    count={String(section.questIds.length)}
                    collapsed={collapsed.has(section.key)}
                    onToggle={() => toggleSection(section.key)}
                >
                    {section.questIds.map((questId) => {
                        const quest = byId.get(questId) as PageQuest;
                        const status = trackerView.statuses.get(questId);
                        return (
                            <QuestRow
                                key={`${section.key}:${questId}`}
                                quest={quest}
                                state={status?.state}
                                source={status?.source}
                                mark={data.marks[questId]?.state}
                                pinOverride={data.pinOverrides[questId]}
                                tracked={tracked.has(questId)}
                                groups={data.groups}
                            />
                        );
                    })}
                </Section>
            ))}
            {managing && (
                <ManageLabelsDialog
                    set={data.groups}
                    title="Manage groups"
                    noun={GROUP_NOUN}
                    targets={QUEST_NOUN}
                    onCreate={(name) => dispatch(questGroupCreated({ id: crypto.randomUUID(), name }))}
                    onRename={(id, name) => dispatch(questGroupRenamed({ id, name }))}
                    onDelete={(id) => {
                        dispatch(questGroupDeleted(id));
                        // Its section key would otherwise stay in the saved view for good.
                        onView({ collapsed: savedView.collapsed.filter((key) => key !== `group:${id}`) });
                    }}
                    onClose={() => setManaging(false)}
                />
            )}
        </div>
    );
}
