import type { ReactNode } from "react";

import Section from "../shell/Section";
import type { FirSection } from "./categories";
import type { FirRow } from "./types";

type Props = {
    section: FirSection;
    collapsed: string[];
    // While searching every section is open.
    locked: boolean;
    onToggle: (key: string) => void;
    renderRow: (row: FirRow, sectionKey: string) => ReactNode;
    // A quest's section gets a button that opens the quest.
    onOpenQuest?: (questId: string) => void;
};

// A section with its rows, then its subsections.
export default function FirSectionView({ section, collapsed, locked, onToggle, renderRow, onOpenQuest }: Props) {
    const questId = section.questId;
    return (
        <Section
            title={section.title}
            count={`${section.stillNeeded} still needed`}
            collapsed={collapsed.includes(section.key)}
            locked={locked}
            onToggle={() => onToggle(section.key)}
            action={
                questId !== undefined && onOpenQuest ? (
                    <button
                        type="button"
                        className="fir-open-quest"
                        aria-label={`Open ${section.title}`}
                        title="Open on the Quests page"
                        onClick={() => onOpenQuest(questId)}
                    >
                        ↗
                    </button>
                ) : undefined
            }
        >
            {section.rows.map((row) => renderRow(row, section.key))}
            {section.children.map((child) => (
                <FirSectionView
                    key={child.key}
                    section={child}
                    collapsed={collapsed}
                    locked={locked}
                    onToggle={onToggle}
                    renderRow={renderRow}
                    onOpenQuest={onOpenQuest}
                />
            ))}
        </Section>
    );
}
