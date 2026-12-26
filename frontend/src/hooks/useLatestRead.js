import { useCallback, useRef } from "react";

// Keep at most one active read per resource, including event-triggered reloads.
export const useLatestRead = () => {
    const controller = useRef(null);
    const cancel = useCallback(() => {
        controller.current?.abort();
        controller.current = null;
    }, []);
    const begin = useCallback(() => {
        cancel();
        controller.current = new AbortController();
        return controller.current.signal;
    }, [cancel]);
    return [begin, cancel];
};

// Launch I/O after the commit, not during the effect's synchronous phase.
// Strict Mode's immediate setup/cleanup cycle can discard the queued start.
export const deferRead = (read, cancel) => {
    let active = true;
    queueMicrotask(() => { if (active) void read(); });
    return () => { active = false; cancel(); };
};
