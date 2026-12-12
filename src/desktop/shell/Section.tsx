import type { ReactNode } from "react";

import "./section.css";

type Props = {
    title: string;
    count: string;
    collapsed: boolean;
    onToggle: () => void;
    children: ReactNode;
};

// A titled block that opens and closes. A closed one doesn't render its children.
export default function Section({ title, count, collapsed, onToggle, children }: Props) {
    return (
        <section className="desktop-section">
            <button type="button" className="desktop-section-header" aria-expanded={!collapsed} onClick={onToggle}>
                <span className="desktop-section-arrow" aria-hidden="true">
                    {collapsed ? "\u25B8" : "\u25BE"}
                </span>
                <span className="desktop-section-title">{title}</span>
                <span className="desktop-section-count">{count}</span>
            </button>
            {collapsed ? null : <div className="desktop-section-body">{children}</div>}
        </section>
    );
}
