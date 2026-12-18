import type { LabelSet } from "../labels/types";
import { labelTarget } from "./categories";
import {
    type CategoryRule,
    type CategoryRules,
    inHandbookCategory,
    type RuleContext,
    ruleMatches,
    sameRule,
} from "./rules";
import type { FirRow, FirSource } from "./types";

// The player's categories a row is in: those ticked by hand, and those a rule gives it (label id →
// the first include that matched; never one of the hand-ticked ones).
export type Membership = { manual: string[]; rule: Map<string, CategoryRule> };

export type MembershipInput = {
    custom: LabelSet;
    rules: CategoryRules;
    itemSources: Map<string, FirSource[]>; // from itemSources()
    ctx: RuleContext;
};

// The sources of every row of an item together, by what its categories attach to: an item's FIR and
// non-FIR rows then share what the rules give them.
export function itemSources(rows: FirRow[]): Map<string, FirSource[]> {
    const out = new Map<string, FirSource[]>();
    for (const row of rows) {
        const target = labelTarget(row);
        out.set(target, [...(out.get(target) ?? []), ...row.sources]);
    }
    return out;
}

// A part of an item is judged on its own origin by the rules on traders, quests and stations; hand
// ticks and handbook rules hold for the whole item.
export function membershipOf(row: FirRow, input: MembershipInput): Membership {
    const { custom, rules, ctx } = input;
    const exists = (id: string) => custom.labels.some((label) => label.id === id);
    const manual = (custom.assigned[labelTarget(row)] ?? []).filter(exists);
    const sources = row.part !== undefined ? row.sources : (input.itemSources.get(labelTarget(row)) ?? row.sources);
    const rule = new Map<string, CategoryRule>();
    for (const [labelId, includes] of Object.entries(rules)) {
        if (!exists(labelId) || manual.includes(labelId)) continue;
        const hit = includes.find((include) => ruleMatches(include, row.itemIds, sources, ctx));
        if (hit) rule.set(labelId, hit);
    }
    return { manual, rule };
}

export const labelIdsOf = (m: Membership): string[] => [...m.manual, ...m.rule.keys()];

// hidden: "handbook:<id>" (with its subcategories), "custom:<label id>" or "custom:none".
export function isHidden(row: FirRow, m: Membership, hidden: string[], ctx: RuleContext): boolean {
    if (hidden.length === 0) return false;
    const labelIds = labelIdsOf(m);
    if (labelIds.length === 0 && hidden.includes("custom:none")) return true;
    if (labelIds.some((id) => hidden.includes(`custom:${id}`))) return true;
    return hidden.some(
        (entry) =>
            entry.startsWith("handbook:") &&
            row.itemIds.some((id) => inHandbookCategory(ctx.items.get(id), entry.slice(9), ctx.handbook)),
    );
}

export function sameMembership(a: Membership, b: Membership): boolean {
    if (a.manual.length !== b.manual.length || a.manual.some((id, i) => id !== b.manual[i])) return false;
    if (a.rule.size !== b.rule.size) return false;
    for (const [id, rule] of a.rule) {
        const other = b.rule.get(id);
        if (!other || !sameRule(other, rule)) return false;
    }
    return true;
}
