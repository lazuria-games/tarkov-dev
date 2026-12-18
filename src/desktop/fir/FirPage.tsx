import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
    Button,
    Checkbox,
    FormControlLabel,
    MenuItem,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
} from "@mui/material";

import useHideoutData from "../../features/hideout/index.js";
import useItemsData, { useHandbookData } from "../../features/items/index.js";
import useQuestsData from "../../features/quests/index.js";
import type { LabelEdit } from "../labels/LabelChips";
import LabelPicker from "../labels/LabelPicker";
import ManageLabelsDialog from "../labels/ManageLabelsDialog";
import LazyRow from "../shell/LazyRow";
import type { DesktopDispatch, DesktopRootState } from "../store";
import { selectTrackerView } from "../tracker/selectors";
import { firViewChanged } from "../views/viewsSlice";
import type { FirGroupBy, FirSplit } from "../views/types";
import { firLayout, type HandbookCategory, labelTarget } from "./categories";
import { dataState, type FetchStatus } from "./data-state";
import { builtLevel, setBuiltLevel } from "./hideout";
import { CATEGORY_NOUN, ITEM_NOUN } from "./fir-text";
import { firRows } from "./needs";
import {
    builtSet,
    itemCategoryCreated,
    itemCategoryDeleted,
    itemCategoryRenamed,
    categoryRuleAdded,
    categoryRuleRemoved,
    itemCategoryToggled,
    questIgnored,
    questRestored,
    showNonFirSet,
} from "./firSlice";
import FirRowView from "./FirRowView";
import FirSectionView from "./FirSectionView";
import FirFilterMenu from "./FirFilterMenu";
import { itemSources, type Membership, membershipOf, sameMembership } from "./membership";
import { placeKey } from "./origin";
import { type CategoryRule, ruleNames, ruleOptions, ruleText } from "./rules";
import CategoryRulesEditor from "./CategoryRulesEditor";
import IgnoredQuestsList from "./IgnoredQuestsList";
import type { FirItem, FirQuest, FirStation } from "./types";
import "./fir.css";

type View = "items" | "hideout";
type Status = FetchStatus;

type Props = {
    // Shows a quest on the Quests page.
    onOpenQuest?: (questId: string) => void;
};

export default function FirPage({ onOpenQuest }: Props = {}) {
    const dispatch = useDispatch<DesktopDispatch>();
    const { data: quests, status: questsStatus } = useQuestsData() as { data: FirQuest[]; status: Status };
    const { data: stations, status: hideoutStatus } = useHideoutData() as { data: FirStation[]; status: Status };
    const { data: items, status: itemsStatus } = useItemsData() as { data: FirItem[]; status: Status };
    // Only for grouping: if it isn't ready or fails, the rows go under "Other".
    const { data: handbook } = useHandbookData() as { data?: { handbookCategories?: HandbookCategory[] } };
    const handbookCategories = handbook?.handbookCategories;
    const view = useSelector(selectTrackerView);
    const firView = useSelector((root: DesktopRootState) => root.views.data.fir);
    const faction = useSelector((root: DesktopRootState) => root.tracker.data.faction);
    const fir = useSelector((root: DesktopRootState) => root.fir.data);
    const [mode, setMode] = useState<View>("items");
    const [search, setSearch] = useState("");
    // Where Manage categories opens: at the top, or at its ignored quests.
    const [managing, setManaging] = useState<false | "top" | "ignored">(false);
    const [editing, setEditing] = useState<LabelEdit | null>(null);
    const [alsoBuilt, setAlsoBuilt] = useState<string[]>([]);
    const [scroller, setScroller] = useState<HTMLDivElement | null>(null);

    const state = dataState([
        { status: questsStatus, hasData: quests.length > 0 },
        { status: hideoutStatus, hasData: stations.length > 0 },
        { status: itemsStatus, hasData: items.length > 0 },
    ]);
    const ready = state === "ready";
    // While searching every section is open: a match inside a closed one would look like no match.
    const searching = search.trim() !== "";

    const { built, owned, showNonFir, categories, ignoredQuests } = fir;
    const rows = useMemo(
        () =>
            ready
                ? firRows(
                      {
                          quests,
                          stations,
                          items,
                          statuses: view.statuses,
                          faction,
                          fir: { built, owned, showNonFir, ignoredQuests },
                      },
                      search,
                  )
                : [],
        [ready, quests, stations, items, view.statuses, faction, built, owned, showNonFir, ignoredQuests, search],
    );
    const { groupBy, split, hidden } = firView;
    const layout = useMemo(
        () =>
            firLayout(rows, {
                view: { groupBy, split, hidden },
                items,
                categories: handbookCategories ?? [],
                custom: categories,
                rules: fir.rules,
            }),
        [rows, groupBy, split, hidden, items, handbookCategories, categories, fir.rules],
    );
    const { sections, stillNeeded } = layout;

    // Each row's membership stays the same object while it doesn't change, so ticking a category
    // draws again only the rows it changes.
    const lastMembershipsRef = useRef(new Map<string, Membership>());
    const memberships = useMemo(() => {
        const next = new Map<string, Membership>();
        for (const [key, m] of layout.memberships) {
            const old = lastMembershipsRef.current.get(key);
            next.set(key, old && sameMembership(old, m) ? old : m);
        }
        return next;
    }, [layout]);
    useEffect(() => {
        lastMembershipsRef.current = memberships;
    }, [memberships]);

    const names = useMemo(
        () => ruleNames(quests, stations, handbookCategories ?? []),
        [quests, stations, handbookCategories],
    );
    // The editing target's categories that rules give: locked in the picker.
    const locked = useMemo(() => {
        const row = editing && rows.find((r) => labelTarget(r) === editing.targetId);
        if (!row) return undefined;
        const ctx = {
            items: new Map(items.map((i) => [i.id, i])),
            handbook: new Map((handbookCategories ?? []).map((c) => [c.id, c])),
        };
        const m = membershipOf(row, { custom: categories, rules: fir.rules, itemSources: itemSources(rows), ctx });
        return new Map([...m.rule].map(([id, rule]) => [id, `From rule "${ruleText(rule, names)}"`]));
    }, [editing, rows, items, handbookCategories, categories, fir.rules, names]);
    const ignoredCount = fir.ignoredQuests.filter((id) => quests.some((q) => q.id === id)).length;
    const ruleChoices = useCallback(
        (kind: CategoryRule["kind"]) => ruleOptions(kind, quests, stations, handbookCategories ?? []),
        [quests, stations, handbookCategories],
    );
    const ignoreQuest = useCallback((questId: string) => dispatch(questIgnored(questId)), [dispatch]);

    const toggleSection = (key: string) =>
        dispatch(
            firViewChanged({
                collapsed: firView.collapsed.includes(key)
                    ? firView.collapsed.filter((k) => k !== key)
                    : [...firView.collapsed, key],
            }),
        );

    const createCategory = useCallback(
        (name: string) => dispatch(itemCategoryCreated({ id: crypto.randomUUID(), name })),
        [dispatch],
    );
    const createCategoryFor = useCallback(
        (targetId: string, name: string) => {
            const id = crypto.randomUUID();
            dispatch(itemCategoryCreated({ id, name }));
            dispatch(itemCategoryToggled({ targetId, labelId: id }));
        },
        [dispatch],
    );
    const toggleCategoryOf = useCallback(
        (targetId: string, labelId: string) => dispatch(itemCategoryToggled({ targetId, labelId })),
        [dispatch],
    );
    const closePicker = useCallback(() => setEditing(null), []);
    const renameCategory = useCallback(
        (id: string, name: string) => dispatch(itemCategoryRenamed({ id, name })),
        [dispatch],
    );
    const deleteCategory = useCallback(
        (id: string) => {
            dispatch(itemCategoryDeleted(id));
            dispatch(
                firViewChanged({
                    collapsed: firView.collapsed.filter((k) => k !== `custom:${id}`),
                    hidden: firView.hidden.filter((k) => k !== `custom:${id}`),
                }),
            );
        },
        [dispatch, firView.collapsed, firView.hidden],
    );

    const sortedStations = useMemo(
        () => (ready ? [...stations].sort((a, b) => a.name.localeCompare(b.name)) : []),
        [ready, stations],
    );

    const hint =
        state === "failed"
            ? "Could not load item or hideout data."
            : state === "loading"
              ? "Loading item and hideout data…"
              : null;

    const changeLevel = (station: FirStation, level: number) => {
        const result = setBuiltLevel(stations, fir.built, station.id, level);
        dispatch(builtSet(result.built));
        setAlsoBuilt(
            result.alsoBuilt.map((entry) => {
                const name = stations.find((s) => s.id === entry.stationId)?.name ?? entry.stationId;
                return `${name} ${entry.level}`;
            }),
        );
    };

    return (
        <div ref={setScroller} className="desktop-fir">
            <ToggleButtonGroup
                exclusive
                size="small"
                value={mode}
                onChange={(_event, value: View | null) => value && setMode(value)}
                className="fir-toggle"
            >
                <ToggleButton value="items">Items</ToggleButton>
                <ToggleButton value="hideout">Hideout</ToggleButton>
            </ToggleButtonGroup>
            {hint && <div className="fir-hint">{hint}</div>}
            {!hint && mode === "items" && (
                <>
                    <div className="fir-controls">
                        <TextField
                            size="small"
                            label="Search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                        <FormControlLabel
                            control={
                                <Checkbox
                                    size="small"
                                    checked={fir.showNonFir}
                                    onChange={(event) => dispatch(showNonFirSet(event.target.checked))}
                                />
                            }
                            label="Show non-FIR items"
                        />
                        <TextField
                            select
                            size="small"
                            label="Group by"
                            value={firView.groupBy}
                            onChange={(event) =>
                                dispatch(firViewChanged({ groupBy: event.target.value as FirGroupBy }))
                            }
                            sx={{ minWidth: 160 }}
                        >
                            <MenuItem value="category">Category</MenuItem>
                            <MenuItem value="custom">My categories</MenuItem>
                            <MenuItem value="origin">Origin</MenuItem>
                        </TextField>
                        {firView.groupBy === "custom" && (
                            <TextField
                                select
                                size="small"
                                label='Split "No category" by'
                                value={firView.split}
                                onChange={(event) =>
                                    dispatch(firViewChanged({ split: event.target.value as FirSplit }))
                                }
                                sx={{ minWidth: 200 }}
                            >
                                <MenuItem value="category">Category</MenuItem>
                                <MenuItem value="origin">Origin</MenuItem>
                            </TextField>
                        )}
                        <FirFilterMenu
                            hidden={firView.hidden}
                            handbook={handbookCategories ?? []}
                            labels={categories.labels}
                            onChange={(next) => dispatch(firViewChanged({ hidden: next }))}
                        />
                        <Button size="small" color="inherit" onClick={() => setManaging("top")}>
                            Manage categories
                        </Button>
                    </div>
                    {managing && (
                        <ManageLabelsDialog
                            set={categories}
                            title="Manage categories"
                            noun={CATEGORY_NOUN}
                            targets={ITEM_NOUN}
                            onCreate={createCategory}
                            onRename={renameCategory}
                            onDelete={deleteCategory}
                            onClose={() => setManaging(false)}
                            renderExtra={(label) => (
                                <CategoryRulesEditor
                                    label={label}
                                    rules={fir.rules[label.id] ?? []}
                                    names={names}
                                    options={ruleChoices}
                                    onAdd={(rule) => dispatch(categoryRuleAdded({ labelId: label.id, rule }))}
                                    onRemove={(rule) => dispatch(categoryRuleRemoved({ labelId: label.id, rule }))}
                                />
                            )}
                        >
                            <IgnoredQuestsList
                                ignored={fir.ignoredQuests}
                                names={names.quest}
                                autoScroll={managing === "ignored"}
                                onRestore={(questId) => dispatch(questRestored(questId))}
                            />
                        </ManageLabelsDialog>
                    )}
                    <div className="fir-hint fir-count-line">
                        {`${stillNeeded} items still needed`}
                        {layout.hidden > 0 && ` · ${layout.hidden} hidden`}
                        {ignoredCount > 0 && (
                            <>
                                {" · "}
                                <button type="button" className="fir-link" onClick={() => setManaging("ignored")}>
                                    {`${ignoredCount} ${ignoredCount === 1 ? "quest" : "quests"} ignored`}
                                </button>
                            </>
                        )}
                    </div>
                    {rows.length === 0 && (
                        <div className="fir-hint">{searching ? "No items match." : "Nothing left to collect."}</div>
                    )}
                    {rows.length > 0 && sections.length === 0 && (
                        <div className="fir-hint">Every item is hidden by the filter.</div>
                    )}
                    {sections.map((section) => (
                        <FirSectionView
                            key={section.key}
                            section={section}
                            collapsed={firView.collapsed}
                            locked={searching}
                            onToggle={toggleSection}
                            onOpenQuest={onOpenQuest}
                            renderRow={(row, sectionKey) => (
                                <LazyRow key={`${sectionKey}:${placeKey(row)}`} root={scroller}>
                                    <FirRowView
                                        row={row}
                                        labels={categories.labels}
                                        labelIds={categories.assigned[labelTarget(row)]}
                                        rules={memberships.get(placeKey(row))?.rule}
                                        names={names}
                                        onEdit={setEditing}
                                        onOpenQuest={onOpenQuest}
                                        onIgnoreQuest={ignoreQuest}
                                    />
                                </LazyRow>
                            )}
                        />
                    ))}
                    <LabelPicker
                        set={categories}
                        noun={CATEGORY_NOUN}
                        edit={editing}
                        locked={locked}
                        onToggle={toggleCategoryOf}
                        onCreate={createCategoryFor}
                        onClose={closePicker}
                    />
                </>
            )}
            {!hint && mode === "hideout" && (
                <>
                    {alsoBuilt.length > 0 && <div className="fir-hint">Also marked built: {alsoBuilt.join(", ")}.</div>}
                    {sortedStations.map((station) => (
                        <div key={station.id} className="fir-station">
                            <span className="fir-name">{station.name}</span>
                            <TextField
                                select
                                size="small"
                                value={builtLevel(stations, fir.built, station.id)}
                                onChange={(event) => changeLevel(station, Number(event.target.value))}
                                slotProps={{ htmlInput: { "aria-label": `${station.name} level` } }}
                                sx={{ minWidth: 140 }}
                            >
                                <MenuItem value={0}>Not built</MenuItem>
                                {station.levels.map((level) => (
                                    <MenuItem key={level.level} value={level.level}>
                                        Level {level.level}
                                    </MenuItem>
                                ))}
                            </TextField>
                        </div>
                    ))}
                </>
            )}
        </div>
    );
}
