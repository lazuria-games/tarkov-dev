import { useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Checkbox,
    FormControlLabel,
    MenuItem,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
} from "@mui/material";

import useHideoutData from "../../features/hideout/index.js";
import useItemsData from "../../features/items/index.js";
import useQuestsData from "../../features/quests/index.js";
import type { DesktopDispatch, DesktopRootState } from "../store";
import { selectTrackerView } from "../tracker/selectors";
import { dataState, type FetchStatus } from "./data-state";
import { builtLevel, setBuiltLevel } from "./hideout";
import { clampOwned, firRows } from "./needs";
import { builtSet, ownedSet, showNonFirSet } from "./firSlice";
import type { FirItem, FirQuest, FirRow, FirStation } from "./types";
import "./fir.css";

type View = "items" | "hideout";
type Status = FetchStatus;

function FirRowView({ row }: { row: FirRow }) {
    const dispatch = useDispatch<DesktopDispatch>();
    return (
        <Accordion
            disableGutters
            className={row.have === row.need ? "fir-row-done" : undefined}
            slotProps={{ transition: { unmountOnExit: true } }}
        >
            <AccordionSummary>
                <div className="fir-summary">
                    {row.iconLink ? (
                        <img className="fir-icon" src={row.iconLink} alt="" width={32} height={32} />
                    ) : (
                        <span className="fir-icon" />
                    )}
                    <span className="fir-name">{row.name}</span>
                    {!row.fir && <span className="fir-chip">not FIR</span>}
                    <span className="fir-count">
                        {row.have} / {row.need}
                    </span>
                </div>
            </AccordionSummary>
            <AccordionDetails>
                {row.sources.map((source) => (
                    <div key={source.id} className="fir-source">
                        <span className="fir-source-text">
                            {source.label}
                            {source.conditions.length > 0 ? ` · ${source.conditions.join(" · ")}` : ""}
                        </span>
                        <TextField
                            type="number"
                            size="small"
                            value={source.owned}
                            onChange={(event) =>
                                dispatch(
                                    ownedSet({
                                        sourceId: source.id,
                                        count: clampOwned(event.target.value, source.need),
                                    }),
                                )
                            }
                            slotProps={{
                                htmlInput: { "min": 0, "max": source.need, "aria-label": `Owned for ${source.label}` },
                            }}
                            sx={{ width: 90 }}
                        />
                        <span className="fir-count">/ {source.need}</span>
                    </div>
                ))}
            </AccordionDetails>
        </Accordion>
    );
}

export default function FirPage() {
    const dispatch = useDispatch<DesktopDispatch>();
    const { data: quests, status: questsStatus } = useQuestsData() as { data: FirQuest[]; status: Status };
    const { data: stations, status: hideoutStatus } = useHideoutData() as { data: FirStation[]; status: Status };
    const { data: items, status: itemsStatus } = useItemsData() as { data: FirItem[]; status: Status };
    const view = useSelector(selectTrackerView);
    const faction = useSelector((root: DesktopRootState) => root.tracker.data.faction);
    const fir = useSelector((root: DesktopRootState) => root.fir.data);
    const [mode, setMode] = useState<View>("items");
    const [search, setSearch] = useState("");
    const [loadedOnce, setLoadedOnce] = useState(false);
    const [alsoBuilt, setAlsoBuilt] = useState<string[]>([]);

    const state = dataState([questsStatus, hideoutStatus, itemsStatus], loadedOnce);
    const ready = state === "ready";
    if (ready && !loadedOnce) setLoadedOnce(true);

    const rows = useMemo(
        () => (ready ? firRows({ quests, stations, items, statuses: view.statuses, faction, fir }, search) : []),
        [ready, quests, stations, items, view.statuses, faction, fir, search],
    );
    const stillNeeded = rows.filter((row) => row.have < row.need).length;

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
        <div className="desktop-fir">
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
                    </div>
                    <div className="fir-hint">{stillNeeded} items still needed</div>
                    {rows.length === 0 && (
                        <div className="fir-hint">{search.trim() ? "No items match." : "Nothing left to collect."}</div>
                    )}
                    {rows.map((row) => (
                        <FirRowView key={row.key} row={row} />
                    ))}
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
