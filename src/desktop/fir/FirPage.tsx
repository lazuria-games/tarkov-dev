import { useCallback, useMemo, useState } from "react";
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
import Section from "../shell/Section";
import type { DesktopDispatch, DesktopRootState } from "../store";
import { selectTrackerView } from "../tracker/selectors";
import { firViewChanged } from "../views/viewsSlice";
import type { FirGroupBy } from "../views/types";
import { firSections, type HandbookCategory, labelTarget } from "./categories";
import { dataState, type FetchStatus } from "./data-state";
import { builtLevel, setBuiltLevel } from "./hideout";
import { CATEGORY_NOUN, ITEM_NOUN } from "./fir-text";
import { firRows } from "./needs";
import {
    builtSet,
    itemCategoryCreated,
    itemCategoryDeleted,
    itemCategoryRenamed,
    itemCategoryToggled,
    showNonFirSet,
} from "./firSlice";
import FirRowView from "./FirRowView";
import type { FirItem, FirQuest, FirStation } from "./types";
import "./fir.css";

type View = "items" | "hideout";
type Status = FetchStatus;

type Props = {
    // Shows a quest on the Quests page.
    onOpenQuest?: (questId: string) => void;
};

export default function FirPage(_props: Props = {}) {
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
    const [managing, setManaging] = useState(false);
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
    const stillNeeded = rows.filter((row) => row.have < row.need).length;

    const sections = useMemo(
        () =>
            firSections(rows, {
                groupBy: firView.groupBy,
                items,
                categories: handbookCategories ?? [],
                custom: categories,
            }),
        [rows, firView.groupBy, items, handbookCategories, categories],
    );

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
            dispatch(firViewChanged({ collapsed: firView.collapsed.filter((k) => k !== `custom:${id}`) }));
        },
        [dispatch, firView.collapsed],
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
                            <MenuItem value="none">None</MenuItem>
                        </TextField>
                        <Button size="small" color="inherit" onClick={() => setManaging(true)}>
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
                        />
                    )}
                    <div className="fir-hint">{stillNeeded} items still needed</div>
                    {rows.length === 0 && (
                        <div className="fir-hint">{searching ? "No items match." : "Nothing left to collect."}</div>
                    )}
                    {sections.map((section) => (
                        <Section
                            key={section.key}
                            title={section.title}
                            count={`${section.stillNeeded} still needed`}
                            collapsed={firView.collapsed.includes(section.key)}
                            locked={searching}
                            onToggle={() => toggleSection(section.key)}
                        >
                            {section.rows.map((row) => (
                                <LazyRow key={`${section.key}:${row.key}`} root={scroller}>
                                    <FirRowView
                                        row={row}
                                        labels={categories.labels}
                                        labelIds={categories.assigned[labelTarget(row)]}
                                        onEdit={setEditing}
                                    />
                                </LazyRow>
                            ))}
                        </Section>
                    ))}
                    <LabelPicker
                        set={categories}
                        noun={CATEGORY_NOUN}
                        edit={editing}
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
