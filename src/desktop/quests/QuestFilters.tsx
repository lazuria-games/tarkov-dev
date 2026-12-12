import { Button, Checkbox, FormControlLabel, MenuItem, TextField } from "@mui/material";

import { sortedLabels } from "../labels/labels";
import type { LabelSet } from "../labels/types";
import type { QuestGroupBy, QuestView } from "../views/types";
import type { QuestFilter } from "./quest-list";
import type { MapRef } from "./quest-maps";
import { STATE_LABELS } from "./quest-text";
import type { QuestState } from "../tracker/types";

const GROUP_BY: { value: QuestGroupBy; label: string }[] = [
    { value: "map", label: "Map" },
    { value: "trader", label: "Trader" },
    { value: "group", label: "My groups" },
    { value: "none", label: "None" },
];

const STATES: { value: QuestFilter; label: string }[] = [
    { value: "active", label: "Active" },
    { value: "all", label: "All" },
    ...(Object.keys(STATE_LABELS) as QuestState[]).map((state) => ({ value: state, label: STATE_LABELS[state] })),
];

type Props = {
    view: QuestView;
    maps: MapRef[];
    traders: { id: string; name: string }[];
    groups: LabelSet;
    search: string;
    onView: (change: Partial<QuestView>) => void;
    onSearch: (text: string) => void;
    onManage: () => void;
};

export default function QuestFilters({ view, maps, traders, groups, search, onView, onSearch, onManage }: Props) {
    return (
        <div className="desktop-quests-filters">
            <TextField
                select
                size="small"
                label="Group by"
                value={view.groupBy}
                onChange={(event) => onView({ groupBy: event.target.value as QuestGroupBy })}
                sx={{ minWidth: 130 }}
            >
                {GROUP_BY.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                        {option.label}
                    </MenuItem>
                ))}
            </TextField>
            <TextField
                select
                size="small"
                label="State"
                value={view.state}
                onChange={(event) => onView({ state: event.target.value as QuestFilter })}
                sx={{ minWidth: 170 }}
            >
                {STATES.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                        {option.label}
                    </MenuItem>
                ))}
            </TextField>
            <TextField
                select
                size="small"
                label="Map"
                value={view.map}
                onChange={(event) => onView({ map: event.target.value })}
                sx={{ minWidth: 150 }}
            >
                <MenuItem value="all">All</MenuItem>
                <MenuItem value="any">Any map</MenuItem>
                {maps.map((map) => (
                    <MenuItem key={map.key} value={map.key}>
                        {map.name}
                    </MenuItem>
                ))}
            </TextField>
            <TextField
                select
                size="small"
                label="Trader"
                value={view.trader}
                onChange={(event) => onView({ trader: event.target.value })}
                sx={{ minWidth: 140 }}
            >
                <MenuItem value="all">All</MenuItem>
                {traders.map((trader) => (
                    <MenuItem key={trader.id} value={trader.id}>
                        {trader.name}
                    </MenuItem>
                ))}
            </TextField>
            <TextField
                select
                size="small"
                label="My group"
                value={view.group}
                onChange={(event) => onView({ group: event.target.value })}
                sx={{ minWidth: 150 }}
            >
                <MenuItem value="all">All</MenuItem>
                <MenuItem value="none">No group</MenuItem>
                {sortedLabels(groups.labels).map((label) => (
                    <MenuItem key={label.id} value={label.id}>
                        {label.name}
                    </MenuItem>
                ))}
            </TextField>
            <FormControlLabel
                label="Tracked only"
                control={
                    <Checkbox
                        size="small"
                        checked={view.trackedOnly}
                        onChange={(event) => onView({ trackedOnly: event.target.checked })}
                    />
                }
            />
            <FormControlLabel
                label="FIR deliveries only"
                control={
                    <Checkbox
                        size="small"
                        checked={view.firOnly}
                        onChange={(event) => onView({ firOnly: event.target.checked })}
                    />
                }
            />
            <TextField size="small" label="Search" value={search} onChange={(event) => onSearch(event.target.value)} />
            <Button variant="outlined" color="inherit" onClick={onManage}>
                Manage groups
            </Button>
        </div>
    );
}
