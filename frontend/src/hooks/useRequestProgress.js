import { useCallback, useState } from "react";

// Loading is tied to the current request, rather than synchronously toggled
// from an effect. Reset on key changes (including A -> B -> A) before paint.
// Callers must abort obsolete requests and only settle an active request.
export const useRequestProgress = (key, enabled = true) => {
    const [state, setState] = useState({ key, enabled, finished: false });
    if (state.key !== key || state.enabled !== enabled) {
        setState({ key, enabled, finished: false });
    }
    const loading = enabled && (state.key !== key || state.enabled !== enabled || !state.finished);
    const finish = useCallback(() => {
        setState((current) => current.key === key && current.enabled === enabled
            ? { ...current, finished: true } : current);
    }, [key, enabled]);
    return { loading, finish };
};
