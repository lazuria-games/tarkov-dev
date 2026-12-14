import { useMemo, useRef } from "react";

import type { Faction } from "../../tracker/types";
import { layoutGraph } from "./graph-layout";
import { buildQuestGraph } from "./quest-graph";
import type { GraphLayout, GraphQuest, QuestGraph } from "./types";

type Plan = { graph: QuestGraph; layout: GraphLayout };

// The quests come as new objects whenever a star or the shown pins change. The graph only takes
// the new shape when what it shows is different, so that nothing is drawn again for nothing.
export function useQuestGraph(quests: GraphQuest[], faction: Faction): Plan {
    const built = useMemo(() => buildQuestGraph(quests, faction), [quests, faction]);
    const json = useMemo(() => JSON.stringify(built), [built]);
    const lastRef = useRef<{ json: string; plan: Plan } | null>(null);
    if (lastRef.current?.json !== json) {
        lastRef.current = { json, plan: { graph: built, layout: layoutGraph(built) } };
    }
    return lastRef.current.plan;
}
