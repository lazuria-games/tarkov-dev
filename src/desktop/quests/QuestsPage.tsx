import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";

import useMapsData from "../../features/maps/index.js";
import useQuestsData from "../../features/quests/index.js";
import { dataState, type FetchStatus } from "../fir/data-state";
import type { LabelEdit } from "../labels/LabelChips";
import LabelPicker from "../labels/LabelPicker";
import ManageLabelsDialog from "../labels/ManageLabelsDialog";
import LazyRow from "../shell/LazyRow";
import Section from "../shell/Section";
import type { DesktopDispatch, DesktopRootState } from "../store";
import { selectTrackerView } from "../tracker/selectors";
import {
    questGroupCreated,
    questGroupDeleted,
    questGroupRenamed,
    questGroupToggled,
    questTracked,
} from "../tracker/trackerSlice";
import { questViewChanged } from "../views/viewsSlice";
import { GROUP_NOUN, QUEST_NOUN } from "./quest-text";
import { questFilterOptions, questSections, validQuestView } from "./quest-list";
import { mapIndex } from "./quest-maps";
import { pinMaps as buildPinMaps } from "./quest-pins";
import QuestFilters from "./QuestFilters";
import QuestRow, { type PageQuest } from "./QuestRow";
import "./quests.css";

type Props = {
    // The id of the quest whose name was clicked on the map.
    fromMap?: string;
    onShowPins?: (mapKeys: string[], objectiveId: string) => void;
};

export default function QuestsPage({ fromMap, onShowPins }: Props = {}) {
    const dispatch = useDispatch<DesktopDispatch>();
    const { data: quests, status: questsStatus } = useQuestsData() as { data: PageQuest[]; status: FetchStatus };
    const { data: maps, status: mapsStatus } = useMapsData() as {
        data?: { id: string; name: string; normalizedName: string }[];
        status: FetchStatus;
    };
    const trackerView = useSelector(selectTrackerView);
    const data = useSelector((root: DesktopRootState) => root.tracker.data);
    const savedView = useSelector((root: DesktopRootState) => root.views.data.quests);
    const [search, setSearch] = useState("");
    const [managing, setManaging] = useState(false);
    const [editing, setEditing] = useState<LabelEdit | null>(null);
    const [scroller, setScroller] = useState<HTMLDivElement | null>(null);

    // Without maps the quests still list (their map sections read "Unknown map"), so once the maps
    // failed the page doesn't wait for them, not even while they are tried again. Their first fetch
    // does hold it back, or every map section would be "Unknown map".
    const [mapsFailed, setMapsFailed] = useState(false);
    if (mapsStatus === "failed" && !mapsFailed) setMapsFailed(true);
    const state = dataState([
        { status: questsStatus, hasData: quests.length > 0 },
        { status: mapsStatus, hasData: mapsFailed || (maps ?? []).length > 0 },
    ]);
    const ready = state === "ready";
    // While searching every section is open: a match inside a closed one would look like no match.
    const searching = search.trim() !== "";

    const mapLookup = useMemo(() => mapIndex(maps ?? []), [maps]);
    const options = useMemo(
        () => questFilterOptions(quests, data.faction, mapLookup),
        [quests, data.faction, mapLookup],
    );
    // A filter on something that is gone counts as "All"; the saved choice stays as it was.
    const view = useMemo(() => validQuestView(savedView, options, data.groups), [savedView, options, data.groups]);
    const sections = useMemo(
        () =>
            ready
                ? questSections(quests, {
                      statuses: trackerView.statuses,
                      faction: data.faction,
                      view,
                      search,
                      tracked: data.tracked,
                      groups: data.groups,
                      maps: mapLookup,
                  })
                : [],
        [ready, quests, trackerView.statuses, data.faction, view, search, data.tracked, data.groups, mapLookup],
    );
    const pinMaps = useMemo(() => buildPinMaps(maps ?? []), [maps]);
    const byId = useMemo(() => new Map(quests.map((quest) => [quest.id, quest])), [quests]);
    const fromQuest = ready && fromMap !== undefined ? byId.get(fromMap) : undefined;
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
    const createGroupFor = useCallback(
        (targetId: string, name: string) => {
            const id = crypto.randomUUID();
            dispatch(questGroupCreated({ id, name }));
            dispatch(questGroupToggled({ targetId, labelId: id }));
        },
        [dispatch],
    );
    const toggleGroupOf = useCallback(
        (targetId: string, labelId: string) => dispatch(questGroupToggled({ targetId, labelId })),
        [dispatch],
    );
    const closePicker = useCallback(() => setEditing(null), []);

    // Starring adds a row to the Tracked section and unstarring takes one away, both above the
    // pointer. The clicked star stays where it was on screen, or the next click would hit another
    // quest. (A star clicked inside Tracked goes away with its row: then there is nothing to keep.)
    const [lastStarred, setLastStarred] = useState<string | null>(null);
    const clickedStarRef = useRef<{ star: HTMLElement; top: number } | null>(null);
    const trackQuest = useCallback(
        (questId: string, track: boolean, star: HTMLElement) => {
            clickedStarRef.current = { star, top: star.getBoundingClientRect().top };
            setLastStarred(questId);
            dispatch(questTracked({ questId, tracked: track }));
        },
        [dispatch],
    );
    useLayoutEffect(() => {
        const clicked = clickedStarRef.current;
        clickedStarRef.current = null;
        if (scroller && clicked?.star.isConnected) {
            scroller.scrollTop += clicked.star.getBoundingClientRect().top - clicked.top;
        }
    }, [data.tracked, scroller]);

    const noHistory = data.events.length === 0 && Object.keys(data.marks).length === 0 && data.imported === null;

    return (
        <div ref={setScroller} className="desktop-quests">
            {noHistory && (
                <div className="desktop-quests-hint">
                    No quest history yet. Play with the app open, or import Quest Viewer progress in Settings.
                </div>
            )}
            {state !== "ready" && (
                <div className="desktop-quests-hint">
                    {state === "failed" ? "Could not load quests." : "Loading quests…"}
                </div>
            )}
            {ready && (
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
            )}
            {ready && sections.length === 0 && !fromQuest && (
                <div className="desktop-quests-hint">No quests match.</div>
            )}
            {fromQuest && (
                // Always open, so it never touches the saved collapsed list.
                <Section key="from-map" title="From the map" count="1" collapsed={false} locked onToggle={() => {}}>
                    <LazyRow key={fromQuest.id} root={scroller} mounted>
                        <QuestRow
                            quest={fromQuest}
                            state={trackerView.statuses.get(fromQuest.id)?.state}
                            source={trackerView.statuses.get(fromQuest.id)?.source}
                            mark={data.marks[fromQuest.id]?.state}
                            pinOverride={data.pinOverrides[fromQuest.id]}
                            tracked={tracked.has(fromQuest.id)}
                            labels={data.groups.labels}
                            labelIds={data.groups.assigned[fromQuest.id]}
                            onTrack={trackQuest}
                            onEdit={setEditing}
                            startOpen
                            pinMaps={pinMaps}
                            onShowPins={onShowPins}
                        />
                    </LazyRow>
                </Section>
            )}
            {sections.map((section) => (
                <Section
                    key={section.key}
                    title={section.title}
                    count={String(section.questIds.length)}
                    collapsed={collapsed.has(section.key)}
                    locked={searching}
                    onToggle={() => toggleSection(section.key)}
                >
                    {section.questIds.map((questId) => {
                        const quest = byId.get(questId) as PageQuest;
                        const status = trackerView.statuses.get(questId);
                        return (
                            <LazyRow
                                key={`${section.key}:${questId}`}
                                root={scroller}
                                // Mounted with its real height, so the page can make up for it exactly.
                                mounted={section.key === "tracked" && questId === lastStarred}
                            >
                                <QuestRow
                                    quest={quest}
                                    state={status?.state}
                                    source={status?.source}
                                    mark={data.marks[questId]?.state}
                                    pinOverride={data.pinOverrides[questId]}
                                    tracked={tracked.has(questId)}
                                    labels={data.groups.labels}
                                    labelIds={data.groups.assigned[questId]}
                                    onTrack={trackQuest}
                                    onEdit={setEditing}
                                    pinMaps={pinMaps}
                                    onShowPins={onShowPins}
                                />
                            </LazyRow>
                        );
                    })}
                </Section>
            ))}
            <LabelPicker
                set={data.groups}
                noun={GROUP_NOUN}
                edit={editing}
                onToggle={toggleGroupOf}
                onCreate={createGroupFor}
                onClose={closePicker}
            />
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
