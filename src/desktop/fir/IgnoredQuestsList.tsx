import { useEffect, useRef } from "react";
import { Button, Typography } from "@mui/material";

type Props = {
    ignored: string[];
    names: Map<string, string>; // quest id → name
    // Scrolls itself into view when it appears, for the page's "quests ignored" link.
    autoScroll: boolean;
    onRestore: (questId: string) => void;
};

// The quests left out of the FIR page, each with a way back.
export default function IgnoredQuestsList({ ignored, names, autoScroll, onRestore }: Props) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (autoScroll) ref.current?.scrollIntoView?.({ block: "start" });
    }, [autoScroll]);

    return (
        <div ref={ref} className="fir-ignored">
            <Typography variant="subtitle2">Ignored quests</Typography>
            {ignored.length === 0 ? <Typography>No ignored quests.</Typography> : null}
            {ignored.map((id) => {
                const name = names.get(id) ?? `Unknown quest (${id})`;
                return (
                    <div key={id} className="fir-ignored-row">
                        <span>{name}</span>
                        <Button
                            size="small"
                            color="inherit"
                            aria-label={`Restore ${name}`}
                            onClick={() => onRestore(id)}
                        >
                            Restore
                        </Button>
                    </div>
                );
            })}
        </div>
    );
}
