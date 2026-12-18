import type { Faction } from "../../tracker/types";
import { GATE_LEVELS } from "./gate-levels";
import { OTHER_TRADER_COLOR, TRADERS } from "./graph-colors";
import type { GateNode, GraphLink, GraphNode, GraphQuest, Lane, QuestGraph, QuestNode } from "./types";

type Counter = { variableId: string; value: number };

const KIND_ORDER: GraphLink["kind"][] = ["complete", "accept", "fail"];

const linkKind = (status: string[]): GraphLink["kind"] =>
    status.includes("complete") ? "complete" : status.includes("active") ? "accept" : "fail";

const plural = (count: number) => `${count} quest${count === 1 ? "" : "s"}`;

// A gate with a missing counter or number is ignored.
function counterOf(requirement: NonNullable<GraphQuest["otherRequirements"]>[number]): Counter | null {
    if (requirement.type !== "globalVariable" || !requirement.variableId) return null;
    if (typeof requirement.value !== "number") return null;
    return { variableId: requirement.variableId, value: requirement.value };
}

function buildLanes(quests: GraphQuest[], names: Map<string, string>): Lane[] {
    const ids = new Set(quests.map((quest) => quest.trader.id));
    const known = TRADERS.filter((trader) => ids.has(trader.id));
    const knownIds = new Set(known.map((trader) => trader.id));
    const others = [...ids]
        .filter((id) => !knownIds.has(id))
        .map((id) => ({ id, name: names.get(id) ?? "Unknown trader" }))
        .sort((a, b) => a.name.localeCompare(b.name));
    return [
        ...known.map((trader) => ({
            traderId: trader.id,
            name: names.get(trader.id) ?? "Unknown trader",
            color: trader.color,
        })),
        ...others.map((trader) => ({ traderId: trader.id, name: trader.name, color: OTHER_TRADER_COLOR })),
    ];
}

function questNode(quest: GraphQuest, traderName: (id: string) => string): QuestNode {
    const needs: string[] = [];
    if ((quest.minPlayerLevel ?? 0) >= 2) needs.push(`Player level ${quest.minPlayerLevel}`);
    for (const need of quest.traderRequirements ?? []) {
        if (need.requirementType === "level") needs.push(`${traderName(need.trader.id)} loyalty level ${need.value}`);
    }
    for (const need of quest.traderRequirements ?? []) {
        if (need.requirementType === "reputation") needs.push(`${traderName(need.trader.id)} reputation ${need.value}`);
    }
    for (const need of quest.otherRequirements ?? []) {
        if (need.type !== "dialogue") continue;
        for (const id of need.traders ?? []) needs.push(`Talk to ${traderName(id)}`);
    }
    return { kind: "quest", id: quest.id, traderId: quest.trader.id, name: quest.name, needs };
}

function gateNode(counter: Counter, traderId: string, traderName: string): GateNode {
    const level = GATE_LEVELS[counter.variableId] ?? null;
    const quests = plural(counter.value);
    return {
        kind: "gate",
        id: `gate:${counter.variableId}:${counter.value}`,
        traderId,
        label: level === null ? quests : `${quests} · LL${level}`,
        title: `Complete ${quests} for ${traderName}` + (level === null ? "" : ` at loyalty level ${level}`),
        level,
        count: counter.value,
    };
}

// Quests of the faction (and of "Any") as nodes, with a link for each quest they need and a gate for
// each "complete N quests of a trader" counter.
export function buildQuestGraph(allQuests: GraphQuest[], faction: Faction): QuestGraph {
    const quests = allQuests.filter((quest) => quest.factionName === "Any" || quest.factionName === faction);
    const ids = new Set(quests.map((quest) => quest.id));
    const names = new Map<string, string>();
    for (const quest of allQuests) {
        if (quest.trader.name && !names.has(quest.trader.id)) names.set(quest.trader.id, quest.trader.name);
    }
    const traderName = (id: string) => names.get(id) ?? "a trader";

    const nodes: GraphNode[] = quests.map((quest) => questNode(quest, traderName));
    const kinds = new Map<string, { link: GraphLink; rank: number }>();
    const gates = new Map<string, GateNode>();
    const addLink = (link: GraphLink, rank: number) => {
        const key = `${link.from}\n${link.to}`;
        const old = kinds.get(key);
        if (!old || rank < old.rank) kinds.set(key, { link, rank });
    };

    for (const quest of quests) {
        for (const need of quest.taskRequirements) {
            // A quest that needs itself, or one that isn't in the graph, gives no line.
            if (!ids.has(need.task.id) || need.task.id === quest.id) continue;
            const kind = linkKind(need.status);
            addLink({ from: need.task.id, to: quest.id, kind }, KIND_ORDER.indexOf(kind));
        }
        for (const requirement of quest.otherRequirements ?? []) {
            const counter = counterOf(requirement);
            if (!counter) continue;
            const gate = gateNode(counter, quest.trader.id, traderName(quest.trader.id));
            if (!gates.has(gate.id)) {
                gates.set(gate.id, gate);
                nodes.push(gate);
            }
            addLink({ from: gate.id, to: quest.id, kind: "gate" }, 0);
        }
    }
    return { lanes: buildLanes(quests, names), nodes, links: [...kinds.values()].map((entry) => entry.link) };
}
