import { useRequestProgress } from "../hooks/useRequestProgress";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FaHeart, FaSyncAlt } from "react-icons/fa";
import api from "../api/axios";
import PostTripCareModal from "../components/PostTripCareModal";
import { usePermissions } from "../context/PermissionContext";
import { formatCalendarDate, todayCalendarDate, toCalendarDateInput } from "../utils/calendarDate";

const filters = [
    ["due", "Contact needed"], ["recovery", "Recovery needed"], ["closeout", "Close out trips"],
    ["feedback-due", "Feedback due"], ["waiting", "Awaiting feedback"], ["done", "Recorded outcomes"], ["all", "All recent trips"],
    ["recovery-closed", "Resolved recoveries"],
];
const ownerOptions = [["attention", "Mine + unassigned"], ["mine", "My care"],
    ["unassigned", "Unassigned"], ["all", "All staff"]];

const PostTripCare = () => {
    const { hasPermission } = usePermissions();
    const [page, setPage] = useState(1);
    const [reloadKey, setReloadKey] = useState(0);
    const [data, setData] = useState(null);
    const [searchParams, setSearchParams] = useSearchParams();
    const filter = filters.some(([value]) => value === searchParams.get("filter")) ? searchParams.get("filter") : "due";
    const owner = ownerOptions.some(([value]) => value === searchParams.get("owner")) ? searchParams.get("owner") : "attention";
    const selectedId = searchParams.get("booking");
    const setSelectedId = (id) => setSearchParams((current) => {
        const params = new URLSearchParams(current);
        if (id) params.set("booking", id);
        else params.delete("booking");
        return params;
    }, { replace: true });
    const selectFilter = (value) => {
        setPage(1);
        setSearchParams((current) => {
            const params = new URLSearchParams(current);
            if (value === "due") params.delete("filter");
            else params.set("filter", value);
            params.delete("booking");
            return params;
        }, { replace: true });
    };
    const selectOwner = (value) => {
        setPage(1);
        setSearchParams((current) => {
            const params = new URLSearchParams(current);
            if (value === "attention") params.delete("owner");
            else params.set("owner", value);
            params.delete("booking");
            return params;
        }, { replace: true });
    };
    const [requestErrorMessage, setError] = useState("");

    const requestKey = JSON.stringify([filter, owner, page, reloadKey]);
    const { loading, finish: finishRequest } = useRequestProgress(requestKey);
    const error = loading ? "" : requestErrorMessage;

    useEffect(() => {
        const controller = new AbortController();
        api.get("/bookings/post-trip-care", { signal: controller.signal, params: { filter, owner, page } })
            .then(({ data: result }) => {
                if (controller.signal.aborted) return;
                if (page > Math.max(1, result.pages)) { setPage(Math.max(1, result.pages)); return; }
                setData(result); setError("");
            })
            .catch((err) => { if (!controller.signal.aborted) { setData(null); setError(err.response?.data?.message || "Could not load post-trip care."); } })
            .finally(() => { if (!controller.signal.aborted) finishRequest(); });
        return () => controller.abort();
    }, [filter, owner, page, reloadKey, finishRequest]);

    const refresh = () => setReloadKey((value) => value + 1);
    const visibleData = data?.filter === filter && data?.owner === owner ? data : null;
    const selected = selectedId ? visibleData?.items.find((item) => item._id === selectedId) || { _id: selectedId } : null;
    return <div>
        <div className="d-flex flex-wrap justify-content-between gap-3 align-items-start mb-4">
            <div><h3 className="mb-1"><FaHeart className="me-2" />Post-trip Care</h3>
                <p className="text-muted mb-0">Close out ended tours, thank guests, and record feedback from the last 90 days.</p></div>
            <button type="button" className="btn btn-outline-secondary" onClick={refresh} disabled={loading}><FaSyncAlt className="me-2" />Refresh</button>
        </div>
        <p className="alert alert-info small">Tours enter this queue the day after their saved end date in Sri Lanka. Assign an owner to coordinate guest care; older records are unassigned until claimed. Drafting or opening a message never sends it or records contact. No message is sent automatically.</p>
        {error && <div className="alert alert-danger" role="alert">{error} <button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={refresh}>Try again</button></div>}
        {visibleData && <div className="row g-3 mb-4">
            {[["Trips to close", visibleData.summary.closeout], ["Guests to contact", visibleData.summary.due],
                ["Awaiting feedback", visibleData.summary.waiting], ["Open recoveries", visibleData.summary.recovery]].map(([label, count]) =>
                <div className="col-6 col-xl-3" key={label}><div className="card border-0 shadow-sm h-100"><div className="card-body"><small className="text-muted">{label}</small><h3 className="mb-0">{count}</h3></div></div></div>)}
        </div>}
        <div className="card border-0 shadow-sm"><div className="card-body">
            <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Guest care owner filter">
                {ownerOptions.map(([value, label]) => <button type="button" key={value} aria-pressed={owner === value}
                    className={`btn btn-sm ${owner === value ? "btn-secondary" : "btn-outline-secondary"}`}
                    onClick={() => selectOwner(value)}>{label}</button>)}
            </div>
            <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Post-trip care filter">
                {filters.map(([value, label]) => <button type="button" key={value} aria-pressed={filter === value}
                    className={`btn btn-sm ${filter === value ? "btn-primary" : "btn-outline-primary"}`}
                    onClick={() => selectFilter(value)}>{label}{value === "feedback-due" && visibleData ? ` (${visibleData.summary.feedbackDue})` : ""}</button>)}
            </div>
            {loading && <p role="status" className="text-muted">Loading recent trips...</p>}
            {!loading && !error && visibleData && <>
                {!visibleData.items.length && <p className="text-muted mb-0">No trips in this view.</p>}
                <div className="d-grid gap-3">
                    {visibleData.items.map((item) => <article className="border rounded p-3" key={item._id}>
                        <div className="d-flex justify-content-between align-items-start flex-wrap gap-2">
                            <div><strong>{item.bookingCode}</strong> · {item.customerName || "Guest"}
                                <div className="small text-muted">Trip ended {formatCalendarDate(item.travelEndDate)} · {item.bookingStatus}</div>
                                <div className="small mt-1">{item.bookingStatus !== "Completed" ? "Needs booking closeout" : item.status}
                                    {item.contactCount ? ` · ${item.contactCount} ${item.contactCount === 1 ? "contact" : "contacts"}` : ""}
                                    {item.feedbackRating != null ? ` · Rating ${item.feedbackRating} / 5` : ""}</div>
                                {item.bookingStatus === "Completed" && <div className="small mt-1">Owner: <strong>{item.ownerName || "Unassigned"}</strong></div>}
                                {item.recoveryStatus && <div className={`small mt-1 ${item.recoveryStatus === "Open" ? "text-danger" : "text-success"}`}>
                                    Recovery {item.recoveryStatus.toLowerCase()}
                                    {item.recoveryStatus === "Open" && item.recoveryFollowUpDate && ` · ${toCalendarDateInput(item.recoveryFollowUpDate) < todayCalendarDate() ? "Overdue" : toCalendarDateInput(item.recoveryFollowUpDate) === todayCalendarDate() ? "Due today" : "Follow up"} ${formatCalendarDate(item.recoveryFollowUpDate)}`}
                                    {item.recoveryStatus === "Open" && !item.recoveryFollowUpDate && " · No follow-up date"}
                                </div>}
                                {item.status === "Contacted" && item.nextFeedbackFollowUpDate && <div className="small mt-1">
                                    Feedback {toCalendarDateInput(item.nextFeedbackFollowUpDate) < todayCalendarDate() ? "overdue" :
                                        toCalendarDateInput(item.nextFeedbackFollowUpDate) === todayCalendarDate() ? "due today" : "follow-up"} · {formatCalendarDate(item.nextFeedbackFollowUpDate)}
                                </div>}
                            </div>
                            <div className="d-flex flex-wrap gap-2">
                                <Link className="btn btn-sm btn-outline-secondary" to={`/bookings?keyword=${encodeURIComponent(item.bookingCode)}`}>Open booking</Link>
                                {item.bookingStatus === "Completed" && <button type="button" className="btn btn-sm btn-outline-primary"
                                    onClick={() => setSelectedId(item._id)}>{hasPermission("booking.update") ? "Manage care" : "View record"}</button>}
                            </div>
                        </div>
                    </article>)}
                </div>
                {visibleData.pages > 1 && <div className="d-flex justify-content-between align-items-center gap-3 mt-4">
                    <small className="text-muted">Page {visibleData.page} of {visibleData.pages} · {visibleData.total} trips</small>
                    <div className="d-flex gap-2"><button type="button" className="btn btn-sm btn-outline-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
                        <button type="button" className="btn btn-sm btn-outline-secondary" disabled={page >= visibleData.pages} onClick={() => setPage(page + 1)}>Next</button></div>
                </div>}
            </>}
        </div></div>
        {selected && <PostTripCareModal key={selected._id} booking={selected} onClose={() => setSelectedId(null)} onChanged={refresh} />}
    </div>;
};

export default PostTripCare;
