import type { FallbackProps } from "react-error-boundary";

import { errorMessage, sentence } from "./error-text";

// What a tab shows instead of its page after a render error.
export default function TabError({ error }: FallbackProps) {
    return (
        <div className="desktop-tab-error" role="alert">
            {`This tab stopped working: ${sentence(errorMessage(error))} Open another tab, or restart the app.`}
        </div>
    );
}
