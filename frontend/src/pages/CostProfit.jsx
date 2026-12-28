import { useRequestProgress } from "../hooks/useRequestProgress";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FaEdit, FaHistory, FaMoneyBillWave, FaPlus, FaSearch, FaTrash } from "react-icons/fa";
import api from "../api/axios";
import PermissionGuard from "../components/PermissionGuard";
import SupplierPaymentRegister from "../components/SupplierPaymentRegister";
import SupplierPaymentVoucherModal from "../components/SupplierPaymentVoucherModal";
import SupplierPaymentEvidenceModal from "../components/SupplierPaymentEvidenceModal";
import SupplierInvoicesModal from "../components/SupplierInvoicesModal";
import SupplierInvoiceRegister from "../components/SupplierInvoiceRegister";
import QuotationRateEstimate from "../components/QuotationRateEstimate";
import { formatCalendarDate, toCalendarDateInput, todayCalendarDate } from "../utils/calendarDate";
import { notifySupplierPayablesChanged } from "../utils/supplierPayableEvents";

const categories = ["Hotel", "Transport", "Guide", "Activities", "Entrance Fees", "Payment Fees", "Other"];
const currencies = ["USD", "LKR", "EUR", "GBP"];
const scheduleFilters = [
    { value: "due7", label: "Due soon" },
    { value: "overdue", label: "Overdue" },
    { value: "later", label: "Later" },
    { value: "unscheduled", label: "No due date" },
    { value: "all", label: "All unpaid" },
];
const blankCost = (currency = "USD") => ({
    category: "Hotel", description: "", amount: "", currency, conversionRate: "1",
    paidAmount: "0", paymentDueDate: "", adjustmentNote: "",
});
const blankPayment = () => ({ amount: "", paymentDate: todayCalendarDate(), method: "Bank transfer", reference: "", note: "" });
const unitemizedPaidCents = (cost) => Math.round((cost.paidAmount ?? 0) * 100) -
    (cost.paymentHistory || []).reduce((sum, entry) =>
        sum + (entry.kind === "payment" ? Math.round(entry.amount * 100) : 0), 0);
const formatMoney = (amount, currency) => amount === null || amount === undefined
    ? "—"
    : `${currency} ${Number(amount).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatRecordedAt = (value) => new Date(value).toLocaleString("en-US", {
    timeZone: "Asia/Colombo", dateStyle: "medium", timeStyle: "short",
});

const CostProfit = () => {
    const [searchParams, setSearchParams] = useSearchParams();
    const type = searchParams.get("type") === "booking" ? "booking" : "quotation";
    const recordId = searchParams.get("id") || "";
    const [records, setRecords] = useState([]);
    const [searchInput, setSearchInput] = useState("");
    const [loadedOverview, setLoadedOverview] = useState({ key: "", data: null });
    const [form, setForm] = useState(blankCost());
    const [editingId, setEditingId] = useState("");
    const [sourceEstimate, setSourceEstimate] = useState(null);
    const [paymentCostId, setPaymentCostId] = useState("");
    const paymentPanelRef = useRef(null);
    const [paymentForm, setPaymentForm] = useState(blankPayment);
    const [paymentSaving, setPaymentSaving] = useState(false);
    const [documentingPayment, setDocumentingPayment] = useState(false);
    const [existingPaymentForm, setExistingPaymentForm] = useState({ ...blankPayment(), paymentDate: "", confirmed: false });
    const [existingPaymentSaving, setExistingPaymentSaving] = useState(false);
    const [existingPaymentError, setExistingPaymentError] = useState("");
    const [voucherPayment, setVoucherPayment] = useState(null);
    const [evidencePayment, setEvidencePayment] = useState(null);
    const [invoiceCostId, setInvoiceCostId] = useState("");
    const [listBusy, setListBusy] = useState(false);
    const [saving, setSaving] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [payables, setPayables] = useState({ items: [], total: 0, limit: 25, page: 1, pages: 0, totalsByCurrency: [] });
    const [payablesFilter, setPayablesFilter] = useState("due7");
    const [payablesPage, setPayablesPage] = useState(1);
    const [payablesError, setPayablesError] = useState("");
    const overviewKey = `${type}/${recordId}`;
    const overview = loadedOverview.key === overviewKey ? loadedOverview.data : null;
    const busy = Boolean(recordId && !overview && !error);

    const loadRecords = useCallback(async (keyword = "") => {
        try {
            setListBusy(true);
            const result = await api.get(type === "quotation" ? "/quotations" : "/bookings", {
                params: { page: 1, limit: 100, ...(keyword ? { keyword } : {}) },
            });
            setRecords(result.data[type === "quotation" ? "quotations" : "bookings"] || []);
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not load records.");
        } finally {
            setListBusy(false);
        }
    }, [type]);

    useEffect(() => {
        let cancelled = false;
        api.get(type === "quotation" ? "/quotations" : "/bookings", { params: { page: 1, limit: 100 } })
            .then(({ data }) => {
                if (!cancelled) setRecords(data[type === "quotation" ? "quotations" : "bookings"] || []);
            })
            .catch((requestError) => {
                if (!cancelled) setError(requestError.response?.data?.message || "Could not load records.");
            });
        return () => { cancelled = true; };
    }, [type]);

    useEffect(() => {
        if (!recordId) {
            return;
        }
        let cancelled = false;
        api.get(`/finance/costs/${type}/${recordId}`)
            .then(({ data }) => {
                if (!cancelled) {
                    setLoadedOverview({ key: `${type}/${recordId}`, data });
                    setForm(blankCost(data.record.currency));
                    setEditingId("");
                    setSourceEstimate(null);
                    setError("");
                }
            })
            .catch((requestError) => {
                if (!cancelled) {
                    setError(requestError.response?.data?.message || "Could not load cost details.");
                }
            });
        return () => { cancelled = true; };
    }, [type, recordId, reloadKey]);

    const { loading: payablesLoading, finish: finishPayablesRequest } = useRequestProgress(JSON.stringify([type, reloadKey, payablesFilter, payablesPage]), type === "booking");

    useEffect(() => {
        if (type !== "booking") return;
        const controller = new AbortController();
        api.get("/finance/costs/schedule", { signal: controller.signal, params: { filter: payablesFilter, page: payablesPage } })
            .then(({ data }) => {
                if (controller.signal.aborted) return;
                if (payablesPage > Math.max(1, data.pages)) {
                    setPayablesPage(Math.max(1, data.pages));
                    return;
                }
                setPayables(data);
                setPayablesError("");
            })
            .catch((requestError) => {
                if (!controller.signal.aborted) setPayablesError(requestError.response?.data?.message || "Could not load supplier payments.");
            })
            .finally(() => { if (!controller.signal.aborted) finishPayablesRequest(); });
        return () => controller.abort();
    }, [type, reloadKey, payablesFilter, payablesPage, finishPayablesRequest]);

    useEffect(() => {
        if (paymentCostId) paymentPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, [paymentCostId]);

    const selectRecord = (nextType, nextId = "") => {
        setError("");
        setSuccess("");
        setEditingId("");
        setSourceEstimate(null);
        setPaymentCostId("");
        setDocumentingPayment(false);
        setExistingPaymentError("");
        setVoucherPayment(null);
        setEvidencePayment(null);
        setInvoiceCostId("");
        if (nextType !== type) setRecords([]);
        setSearchInput("");
        setSearchParams(nextId ? { type: nextType, id: nextId } : { type: nextType });
    };

    const saveCost = async (event) => {
        event.preventDefault();
        if (!overview) return;
        try {
            setSaving(true);
            setError("");
            setSuccess("");
            if (editingId) {
                await api.put(`/finance/costs/${editingId}`, form);
            } else {
                await api.post(`/finance/costs/${type}/${recordId}`, sourceEstimate ? {
                    ...form, estimateId: sourceEstimate._id, estimateVersion: sourceEstimate.__v,
                    confirmedEstimate: sourceEstimate.confirmed,
                } : form);
            }
            setSuccess(editingId ? "Cost updated." : "Cost added.");
            setEditingId("");
            setSourceEstimate(null);
            setForm(blankCost(overview.record.currency));
            setReloadKey((value) => value + 1);
            if (type === "booking") notifySupplierPayablesChanged();
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not save cost.");
        } finally {
            setSaving(false);
        }
    };

    const deleteCost = async (item) => {
        if (!window.confirm(`Delete the cost entry “${item.description}”?`)) return;
        try {
            setError("");
            await api.delete(`/finance/costs/${item._id}`);
            setSuccess("Cost deleted.");
            if (editingId === item._id) {
                setEditingId("");
                setForm(blankCost(overview.record.currency));
            }
            setReloadKey((value) => value + 1);
            if (type === "booking") notifySupplierPayablesChanged();
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not delete cost.");
        }
    };

    const recordPayment = async (event) => {
        event.preventDefault();
        if (!paymentCostId) return;
        try {
            setPaymentSaving(true);
            setError("");
            setSuccess("");
            await api.post(`/finance/costs/${paymentCostId}/payments`, paymentForm);
            setSuccess("Supplier payment recorded.");
            setPaymentForm(blankPayment());
            setReloadKey((value) => value + 1);
            notifySupplierPayablesChanged();
        } catch (requestError) {
            setError(requestError.response?.data?.message || "Could not record supplier payment.");
        } finally {
            setPaymentSaving(false);
        }
    };

    const documentExistingPayment = async (event) => {
        event.preventDefault();
        if (!paymentCost) return;
        try {
            setExistingPaymentSaving(true);
            setExistingPaymentError("");
            const { data } = await api.post(`/finance/costs/${paymentCost._id}/payments/from-paid-total`, {
                ...existingPaymentForm, expectedVersion: paymentCost.__v,
            });
            setSuccess("Existing supplier payment documented without changing the paid total. Review the voucher details before downloading.");
            setDocumentingPayment(false);
            setReloadKey((value) => value + 1);
            setVoucherPayment({ costId: paymentCost._id, paymentId: data.payment._id });
        } catch (requestError) {
            setExistingPaymentError(requestError.response?.data?.message || "Could not document this payment.");
            if (requestError.response?.status === 409) setReloadKey((value) => value + 1);
        } finally {
            setExistingPaymentSaving(false);
        }
    };

    const saleCurrency = overview?.record?.currency || "USD";
    const foreignCurrency = form.currency !== saleCurrency;
    const summary = overview?.summary;
    const today = todayCalendarDate();
    const paymentCost = type === "booking" ? overview?.items.find((item) => item._id === paymentCostId) : null;
    const editingCost = overview?.items.find((item) => item._id === editingId);
    const correctingPaidTotal = type === "booking" && editingCost && Number(form.paidAmount) !== (editingCost.paidAmount ?? 0);
    const openingPaidCents = paymentCost ? unitemizedPaidCents(paymentCost) : 0;
    const supplierBalances = type === "booking" && overview
        ? Object.entries(overview.items.reduce((totals, item) => {
            const remainingCents = Math.round((item.amount - (item.paidAmount ?? 0)) * 100);
            if (remainingCents > 0) totals[item.currency] = (totals[item.currency] || 0) + remainingCents;
            return totals;
        }, {})).sort(([a], [b]) => a.localeCompare(b))
        : [];

    const reviewEstimate = (item) => {
        setEditingId("");
        setSourceEstimate({ _id: item._id, __v: item.__v, confirmed: false });
        setForm({ ...blankCost(saleCurrency), category: item.category, description: item.description,
            amount: String(item.amount), currency: item.currency,
            conversionRate: item.currency === saleCurrency ? "1" : "",
        });
        setError(""); setSuccess("");
        document.getElementById("cost-description")?.focus();
    };

    return (
        <div>
            <div className="mb-4">
                <h2 className="fw-bold mb-1">Cost &amp; Profit</h2>
                <p className="text-muted mb-0">Private supplier costs for quotations and bookings. Client PDFs show selling prices only.</p>
                <p className="small text-muted mt-2 mb-0">Need a supplier payment voucher? Choose <strong>Booking actual costs</strong>, select the booking, then open a cost's <strong>Payments</strong> and choose <strong>Payment voucher / email</strong> beside a recorded payment. Recent payments also appear in the register below.</p>
            </div>

            {error && <div className="alert alert-danger" role="alert">{error}</div>}
            {success && <div className="alert alert-success" role="status">{success}</div>}

            <div className="card border-0 shadow-sm mb-4">
                <div className="card-body">
                    <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Record type">
                        <button type="button" className={`btn ${type === "quotation" ? "btn-primary" : "btn-outline-primary"}`} onClick={() => selectRecord("quotation")}>Quotation estimates</button>
                        <button type="button" className={`btn ${type === "booking" ? "btn-primary" : "btn-outline-primary"}`} onClick={() => selectRecord("booking")}>Booking actual costs</button>
                    </div>
                    <form className="row g-2 align-items-end" onSubmit={(event) => { event.preventDefault(); void loadRecords(searchInput.trim()); }}>
                        <div className="col-md-4">
                            <label className="form-label" htmlFor="cost-search">Find {type}</label>
                            <input id="cost-search" className="form-control" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Customer name or reference" />
                        </div>
                        <div className="col-md-auto">
                            <button className="btn btn-outline-secondary" disabled={listBusy} type="submit"><FaSearch className="me-2" />Search</button>
                        </div>
                        <div className="col-md-5">
                            <label className="form-label" htmlFor="cost-record">Select a {type}</label>
                            <select id="cost-record" className="form-select" value={recordId} onChange={(event) => selectRecord(type, event.target.value)}>
                                <option value="">Choose a {type}</option>
                                {recordId && !records.some((item) => item._id === recordId) && overview && (
                                    <option value={recordId}>{overview.record.reference} · {overview.record.customerName}</option>
                                )}
                                {records.map((item) => (
                                    <option key={item._id} value={item._id}>
                                        {type === "quotation" ? item.quotationNo : item.bookingCode} · {type === "quotation" ? item.clientName : item.customer?.fullName}
                                    </option>
                                ))}
                            </select>
                            <small className="text-muted">Shows the latest 100; search to find older records.</small>
                        </div>
                    </form>
                </div>
            </div>

            {type === "booking" && (
                <div className="card border-0 shadow-sm mb-4">
                    <div className="card-body">
                        <h4 className="fw-bold mb-1">Supplier payment schedule</h4>
                        <p className="text-muted small mb-3">Review unpaid booking costs by Sri Lanka due date. Due soon includes overdue payments, today, and the next six days; amounts stay in each supplier's currency.</p>
                        <div className="d-flex flex-wrap gap-2 mb-3" role="group" aria-label="Supplier payment timing">
                            {scheduleFilters.map(({ value, label }) => <button key={value} type="button" className={`btn btn-sm ${payablesFilter === value ? "btn-primary" : "btn-outline-primary"}`} aria-pressed={payablesFilter === value} onClick={() => { setPayablesFilter(value); setPayablesPage(1); }}>{label}</button>)}
                        </div>
                        {payablesFilter === "unscheduled" && <p className="small text-warning-emphasis">These costs have no supplier due date and will not appear in the header due alert. Open a booking to set a date.</p>}
                        {payablesError && <div className="alert alert-danger" role="alert">{payablesError}</div>}
                        {!payablesError && payablesLoading && <p className="text-muted mb-0">Loading supplier payments...</p>}
                        {!payablesError && !payablesLoading && payables.items.length === 0 &&
                            <p className="text-muted mb-0">No unpaid supplier costs in this view.</p>}
                        {!payablesError && !payablesLoading && payables.items.length > 0 &&
                            <><p className="small mb-2"><strong>Remaining in this view:</strong> {payables.totalsByCurrency.map(({ currency, remaining }) => formatMoney(remaining, currency)).join(" · ")}</p>
                            <div className="table-responsive"><table className="table table-hover align-middle mb-0">
                                    <thead><tr><th>Booking</th><th>Supplier / cost</th><th>Remaining</th><th>Due</th></tr></thead>
                                    <tbody>{payables.items.map((item) => <tr key={item._id}>
                                        <td><button type="button" className="btn btn-link p-0" onClick={() => selectRecord("booking", item.recordId)}>{item.bookingCode}</button>
                                            <div className="small text-muted">{item.customerName}{item.bookingStatus === "Cancelled" ? " · Cancelled booking: verify supplier obligation" : ""}</div></td>
                                        <td>{item.description}</td>
                                        <td>{formatMoney(item.remaining, item.currency)}</td>
                                        <td><span className={item.paymentDueDate && toCalendarDateInput(item.paymentDueDate) < today ? "text-danger fw-semibold" : ""}>
                                            {item.paymentDueDate ? formatCalendarDate(item.paymentDueDate) : "Not set"}{item.paymentDueDate && toCalendarDateInput(item.paymentDueDate) < today ? " · Overdue" : ""}
                                        </span></td>
                                    </tr>)}</tbody>
                                </table></div>
                            <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3">
                                <span className="text-muted small">Showing {(payables.page - 1) * payables.limit + 1}–{Math.min(payables.page * payables.limit, payables.total)} of {payables.total} unpaid costs.</span>
                                {payables.pages > 1 && <div className="d-flex align-items-center gap-2">
                                    <button type="button" className="btn btn-sm btn-outline-secondary" disabled={payablesPage <= 1} onClick={() => setPayablesPage((page) => page - 1)}>Previous</button>
                                    <span className="small">Page {payables.page} of {payables.pages}</span>
                                    <button type="button" className="btn btn-sm btn-outline-secondary" disabled={payablesPage >= payables.pages} onClick={() => setPayablesPage((page) => page + 1)}>Next</button>
                                </div>}
                            </div></>}
                    </div>
                </div>
            )}

            {type === "booking" && <SupplierInvoiceRegister reloadKey={reloadKey}
                onOpenInvoice={(item) => { selectRecord("booking", item.bookingId); setInvoiceCostId(item.costId); }} />}

            {type === "booking" && <SupplierPaymentRegister onSelectBooking={(id) => selectRecord("booking", id)}
                onOpenEvidence={(item) => setEvidencePayment({ costId: item.costId, paymentId: item.paymentId })}
                onOpenVoucher={(item) => setVoucherPayment({ costId: item.costId, paymentId: item.paymentId })}
                onChanged={() => setReloadKey((value) => value + 1)} reloadKey={reloadKey} />}

            {busy && <p className="text-muted">Loading cost details...</p>}
            {!busy && overview && (
                <>
                    <div className="card border-0 shadow-sm mb-4">
                        <div className="card-body">
                            <h4 className="fw-bold mb-1">{overview.record.reference} · {overview.record.customerName}</h4>
                            <p className="text-muted mb-3">{overview.record.title || ""}</p>
                            <div className="row g-3">
                                <div className="col-md-3"><div className="stat-card h-100"><small className="text-muted">Client selling price</small><h5 className="mt-2 mb-0">{formatMoney(summary.saleAmount, saleCurrency)}</h5></div></div>
                                <div className="col-md-3"><div className="stat-card h-100"><small className="text-muted">{type === "quotation" ? "Estimated costs" : "Recorded actual costs"}</small><h5 className="mt-2 mb-0">{formatMoney(summary.costTotal, saleCurrency)}</h5></div></div>
                                <div className="col-md-3"><div className="stat-card h-100"><small className="text-muted">{type === "quotation" ? "Estimated profit" : "Booked profit"}</small><h5 className="mt-2 mb-0">{formatMoney(summary.profit, saleCurrency)}</h5></div></div>
                                <div className="col-md-3"><div className="stat-card h-100"><small className="text-muted">Margin on selling price</small><h5 className="mt-2 mb-0">{summary.marginPercent === null ? "—" : `${summary.marginPercent.toFixed(2)}%`}</h5></div></div>
                            </div>
                            {type === "booking" && <p className="mt-3 mb-0">
                                <strong>Unpaid supplier balances:</strong> {supplierBalances.length
                                    ? supplierBalances.map(([currency, cents]) => formatMoney(cents / 100, currency)).join(" · ")
                                    : "None recorded"}. These are not converted into the booking currency.
                            </p>}
                            {summary.entriesCount === 0 && <p className="text-muted mt-3 mb-0">Add supplier costs to calculate profit. Empty costs are not treated as zero.</p>}
                            {summary.currencyMismatch > 0 && <div className="alert alert-warning mt-3 mb-0">The selling currency changed after {summary.currencyMismatch} cost entry or entries were saved. Edit those entries with a new exchange rate before using the profit figures.</div>}
                            {type === "booking" && <small className="text-muted d-block mt-3">Booked profit uses the full booking price, not cash collected. Update actual costs as supplier bills arrive.</small>}
                            {overview.linkedEstimate && (
                                <div className="alert alert-info mt-3 mb-0">
                                    Original <Link to={`/cost-profit?type=quotation&id=${overview.linkedEstimate.quotationId}`}>quotation {overview.linkedEstimate.reference}</Link> estimated supplier cost: {formatMoney(overview.linkedEstimate.estimatedCost, overview.linkedEstimate.currency)}.
                                    {overview.linkedEstimate.comparable && <> Actual cost difference: {formatMoney(overview.linkedEstimate.costDifference, saleCurrency)} (positive means higher cost).</>}
                                </div>
                            )}
                        </div>
                    </div>

                    {type === "booking" && overview.linkedEstimate?.items?.length > 0 && <div className="card border-0 shadow-sm mb-4">
                        <div className="card-body">
                            <div className="d-flex justify-content-between align-items-center gap-2 flex-wrap"><h5 className="fw-bold mb-1">Quotation supplier estimates to review</h5>
                                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setReloadKey((value) => value + 1)}>Refresh estimates</button></div>
                            <p className="small text-muted mb-3">These are estimates from {overview.linkedEstimate.reference}. Review each supplier's current confirmation or invoice before adding an actual booking cost. No cost or payment is copied automatically.</p>
                            <div className="table-responsive"><table className="table table-hover align-middle mb-0">
                                <thead><tr><th>Estimate</th><th>Quoted amount</th><th>Booking cost</th></tr></thead>
                                <tbody>{overview.linkedEstimate.items.map((item) => <tr key={item._id}>
                                    <td>{item.category} · {item.description}</td><td>{formatMoney(item.amount, item.currency)}</td>
                                    <td>{item.bookingCostId ? <span className="badge text-bg-success">Recorded as booking cost</span>
                                        : <PermissionGuard permission="cost.manage"><button type="button" className="btn btn-sm btn-outline-primary" onClick={() => reviewEstimate(item)}>Review for booking</button></PermissionGuard>}</td>
                                </tr>)}</tbody>
                            </table></div>
                        </div>
                    </div>}

                    <PermissionGuard permission="cost.manage">
                        {type === "quotation" && <PermissionGuard permission="supplier.view">
                            <QuotationRateEstimate key={recordId} quotation={overview.record}
                                onSaved={() => { setSuccess("Estimate added from the selected supplier rate."); setReloadKey((value) => value + 1); }} />
                        </PermissionGuard>}
                        <div className="card border-0 shadow-sm mb-4">
                            <div className="card-body">
                                <h5 className="fw-bold mb-3">{editingId ? "Edit supplier cost" : `Add ${type === "quotation" ? "estimated" : "actual"} supplier cost`}</h5>
                                {sourceEstimate && <div className="alert alert-info">Review the amount against the supplier's current confirmation or invoice. This creates an unpaid booking cost linked to the original estimate; record any transfer separately under Payments.</div>}
                                <form className="row g-3" onSubmit={saveCost}>
                                    <div className="col-md-3">
                                        <label className="form-label" htmlFor="cost-category">Category</label>
                                        <select id="cost-category" className="form-select" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
                                            {categories.map((category) => <option key={category}>{category}</option>)}
                                        </select>
                                    </div>
                                    <div className="col-md-5">
                                        <label className="form-label" htmlFor="cost-description">Supplier / description</label>
                                        <input id="cost-description" className="form-control" required maxLength={200} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="e.g. Hotel room, 2 nights" />
                                    </div>
                                    <div className="col-md-2">
                                        <label className="form-label" htmlFor="cost-amount">Supplier amount</label>
                                        <input id="cost-amount" className="form-control" type="number" min="0.01" step="0.01" required value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} />
                                    </div>
                                    <div className="col-md-2">
                                        <label className="form-label" htmlFor="cost-currency">Currency</label>
                                        <select id="cost-currency" className="form-select" value={form.currency}
                                            disabled={Boolean(editingCost && ((editingCost.paidAmount ?? 0) > 0 || editingCost.paymentHistory?.length))}
                                            onChange={(event) => {
                                                const currency = event.target.value;
                                                setForm({ ...form, currency, conversionRate: currency === saleCurrency ? "1" : "" });
                                            }}>
                                            {currencies.map((currency) => <option key={currency}>{currency}</option>)}
                                        </select>
                                        {editingCost && ((editingCost.paidAmount ?? 0) > 0 || editingCost.paymentHistory?.length) &&
                                            <small className="text-muted">Costs with supplier payments keep their original currency.</small>}
                                    </div>
                                    {foreignCurrency && <div className="col-md-5">
                                        <label className="form-label" htmlFor="cost-rate">1 {form.currency} equals how many {saleCurrency}?</label>
                                        <input id="cost-rate" className="form-control" type="number" min="0.000001" max="1000000" step="0.000001" required value={form.conversionRate} onChange={(event) => setForm({ ...form, conversionRate: event.target.value })} placeholder="Enter your agreed conversion rate" />
                                        <small className="text-muted">Saved with this entry; existing costs are not recalculated automatically.</small>
                                    </div>}
                                    {type === "booking" && <>
                                        {sourceEstimate && <div className="col-12"><div className="form-check">
                                            <input id="estimate-reviewed" className="form-check-input" type="checkbox" required checked={sourceEstimate.confirmed}
                                                onChange={(event) => setSourceEstimate({ ...sourceEstimate, confirmed: event.target.checked })} />
                                            <label htmlFor="estimate-reviewed" className="form-check-label">I reviewed this cost against the supplier's current confirmation or invoice.</label>
                                        </div></div>}
                                        {editingId && <div className="col-md-3">
                                            <label className="form-label" htmlFor="cost-paid">Correct paid total ({form.currency})</label>
                                            <input id="cost-paid" className="form-control" type="number" min="0" max={form.amount || undefined} step="0.01" required
                                                value={form.paidAmount} onChange={(event) => setForm({ ...form, paidAmount: event.target.value })} />
                                        </div>}
                                        <div className="col-md-3">
                                            <label className="form-label" htmlFor="cost-due">Supplier payment due</label>
                                            <input id="cost-due" className="form-control" type="date" value={form.paymentDueDate}
                                                onChange={(event) => setForm({ ...form, paymentDueDate: event.target.value })} />
                                        </div>
                                        {correctingPaidTotal && <div className="col-md-6">
                                            <label className="form-label" htmlFor="cost-adjustment-note">Reason for correction</label>
                                            <input id="cost-adjustment-note" className="form-control" maxLength={300} value={form.adjustmentNote}
                                                onChange={(event) => setForm({ ...form, adjustmentNote: event.target.value })} placeholder="e.g. Corrected bank reconciliation" />
                                        </div>}
                                        {correctingPaidTotal && <div className="col-12"><small className="text-warning-emphasis">Changing the paid total does not create a payment voucher. Use Payments to record a new transfer, or document a transfer already included in the paid total.</small></div>}
                                        <div className="col-12"><small className="text-muted">After adding the cost, use Payments below to record each deposit. Correct paid total only to fix an earlier entry; the change remains in its history.</small></div>
                                    </>}
                                    <div className="col-12 d-flex gap-2">
                                        <button type="submit" className="btn btn-primary" disabled={saving}><FaPlus className="me-2" />{saving ? "Saving..." : editingId ? "Save changes" : "Add cost"}</button>
                                        {(editingId || sourceEstimate) && <button type="button" className="btn btn-outline-secondary" onClick={() => { setEditingId(""); setSourceEstimate(null); setForm(blankCost(saleCurrency)); }}>{editingId ? "Cancel edit" : "Cancel review"}</button>}
                                    </div>
                                </form>
                            </div>
                        </div>
                    </PermissionGuard>

                    <div className="card border-0 shadow-sm">
                        <div className="card-body">
                            <h5 className="fw-bold mb-3">Supplier cost entries</h5>
                            {overview.items.length === 0 ? <p className="text-muted mb-0">No costs recorded yet.</p> : (
                                <div className="table-responsive"><table className="table align-middle">
                                    <thead><tr><th>Category</th><th>Description</th><th>Supplier amount</th>{type === "booking" && <><th>Paid / remaining</th><th>Payment due</th></>}<th>Rate to {saleCurrency}</th><th>In {saleCurrency}</th><th className="text-end">Actions</th></tr></thead>
                                    <tbody>{overview.items.map((item) => <tr key={item._id}>
                                        <td>{item.category}</td><td>{item.description}
                                            {item.estimateSource && <div className="small text-muted mt-1">
                                                From quotation {item.estimateSource.quotationNo} · original {formatMoney(item.estimateSource.amount, item.estimateSource.currency)}
                                                {item.estimateSource.manuallyEdited && <span className="text-warning-emphasis"> · Booking cost differs from the original estimate</span>}
                                            </div>}
                                            {item.rateSource && <div className="small text-muted mt-1">
                                                Rate card r{item.rateSource.rateRevision} · {formatMoney(item.rateSource.rateAmount, item.rateSource.rateCurrency)} / {item.rateSource.unit}
                                                {` × ${item.rateSource.quantity}`} · {formatCalendarDate(item.rateSource.serviceFrom)}–{formatCalendarDate(item.rateSource.serviceTo)}
                                                <br />Source: {item.rateSource.sourceReference}
                                                {item.rateSource.manuallyEdited && <span className="text-warning-emphasis"> · Cost edited after applying rate</span>}
                                            </div>}
                                        </td>
                                        <td>{formatMoney(item.amount, item.currency)}</td>
                                        {type === "booking" && <>
                                            <td>{formatMoney(item.paidAmount ?? 0, item.currency)} paid
                                                <div className="small text-muted">{formatMoney(Math.max(0, Math.round((item.amount - (item.paidAmount ?? 0)) * 100) / 100), item.currency)} remaining</div>
                                                {unitemizedPaidCents(item) > 0 && <div className="small text-primary">Payment details needed for voucher</div>}</td>
                                            <td>{item.paymentDueDate ? formatCalendarDate(item.paymentDueDate) : "Not set"}
                                                {(item.paidAmount ?? 0) < item.amount && item.paymentDueDate && toCalendarDateInput(item.paymentDueDate) < today &&
                                                    <span className="badge text-bg-danger ms-1">Overdue</span>}</td>
                                        </>}
                                        <td>{item.targetCurrency === saleCurrency ? item.conversionRate : `Old target: ${item.targetCurrency}`}</td>
                                        <td>{item.targetCurrency === saleCurrency ? formatMoney(Math.round(item.amount * item.conversionRate * 100) / 100, saleCurrency) : "Revalue required"}</td>
                                        <td className="text-end"><div className="d-flex justify-content-end gap-2">
                                            {type === "booking" && <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => setInvoiceCostId(item._id)}>Invoices</button>}
                                            {type === "booking" && <button type="button" className={`btn btn-sm ${unitemizedPaidCents(item) > 0 ? "btn-outline-primary" : "btn-outline-secondary"}`} aria-label={`Payments and vouchers for ${item.description}`} aria-expanded={paymentCostId === item._id} aria-controls="supplier-payment-history" onClick={() => {
                                                const openingCents = unitemizedPaidCents(item);
                                                setPaymentCostId(paymentCostId === item._id ? "" : item._id);
                                                setPaymentForm(blankPayment());
                                                setDocumentingPayment(openingCents > 0);
                                                if (openingCents > 0) setExistingPaymentForm({ ...blankPayment(), amount: (openingCents / 100).toFixed(2), paymentDate: "", confirmed: false });
                                                setExistingPaymentError("");
                                            }}><FaHistory className="me-1" />{unitemizedPaidCents(item) > 0 ? "Document payment for voucher" : "Payments / vouchers"}</button>}
                                            <PermissionGuard permission="cost.manage"><div className="d-flex justify-content-end gap-2">
                                            <button type="button" className="btn btn-sm btn-outline-primary" title="Edit cost" aria-label={`Edit ${item.description}`} onClick={() => { setEditingId(item._id); setSourceEstimate(null); setForm({ category: item.category, description: item.description, amount: String(item.amount), currency: item.currency, conversionRate: String(item.conversionRate), paidAmount: String(item.paidAmount ?? 0), paymentDueDate: toCalendarDateInput(item.paymentDueDate), adjustmentNote: "" }); document.getElementById("cost-description")?.focus(); }}><FaEdit /></button>
                                            <button type="button" className="btn btn-sm btn-outline-danger" title={(item.paidAmount ?? 0) > 0 || item.paymentHistory?.length ? "Costs with recorded supplier payments cannot be deleted" : "Delete cost"} aria-label={`Delete ${item.description}`} disabled={(item.paidAmount ?? 0) > 0 || Boolean(item.paymentHistory?.length)} onClick={() => void deleteCost(item)}><FaTrash /></button>
                                            </div></PermissionGuard>
                                        </div></td>
                                    </tr>)}</tbody>
                                </table></div>
                            )}
                            {paymentCost && <div id="supplier-payment-history" ref={paymentPanelRef} className="border rounded p-3 mt-3" role="region" aria-label={`Payments for ${paymentCost.description}`}>
                                <div className="small alert alert-info">Before recording a supplier transfer, check the pro forma or invoice reference, amount, currency and review status in <button type="button" className="btn btn-sm btn-link p-0 align-baseline" onClick={() => setInvoiceCostId(paymentCost._id)}>Invoices</button>. Invoice approval does not record a payment.</div>
                                <div className="d-flex justify-content-between align-items-start gap-2">
                                    <div>
                                        <h6 className="fw-bold mb-1">Payments · {paymentCost.description}</h6>
                                        <p className="text-muted small mb-3">{formatMoney(paymentCost.paidAmount ?? 0, paymentCost.currency)} paid · {formatMoney(Math.max(0, Math.round((paymentCost.amount - (paymentCost.paidAmount ?? 0)) * 100) / 100), paymentCost.currency)} remaining</p>
                                    </div>
                                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setPaymentCostId("")}>Close</button>
                                </div>
                                <PermissionGuard permission="cost.manage">
                                    {(paymentCost.paidAmount ?? 0) < paymentCost.amount && <form className="row g-3 mb-4" onSubmit={recordPayment}>
                                        <div className="col-md-2"><label className="form-label" htmlFor="supplier-payment-amount">Amount ({paymentCost.currency})</label>
                                            <input id="supplier-payment-amount" className="form-control" type="number" min="0.01" max={Math.round((paymentCost.amount - (paymentCost.paidAmount ?? 0)) * 100) / 100} step="0.01" required value={paymentForm.amount} onChange={(event) => setPaymentForm({ ...paymentForm, amount: event.target.value })} /></div>
                                        <div className="col-md-2"><label className="form-label" htmlFor="supplier-payment-date">Date paid</label>
                                            <input id="supplier-payment-date" className="form-control" type="date" max={today} required value={paymentForm.paymentDate} onChange={(event) => setPaymentForm({ ...paymentForm, paymentDate: event.target.value })} /></div>
                                        <div className="col-md-2"><label className="form-label" htmlFor="supplier-payment-method">Method</label>
                                            <select id="supplier-payment-method" className="form-select" value={paymentForm.method} onChange={(event) => setPaymentForm({ ...paymentForm, method: event.target.value })}>
                                                {["Bank transfer", "Cash", "Card", "Other"].map((method) => <option key={method}>{method}</option>)}
                                            </select></div>
                                        <div className="col-md-3"><label className="form-label" htmlFor="supplier-payment-reference">Reference (optional)</label>
                                            <input id="supplier-payment-reference" className="form-control" maxLength={100} value={paymentForm.reference} onChange={(event) => setPaymentForm({ ...paymentForm, reference: event.target.value })} placeholder="Bank transfer reference" /></div>
                                        <div className="col-md-3"><label className="form-label" htmlFor="supplier-payment-note">Note (optional)</label>
                                            <input id="supplier-payment-note" className="form-control" maxLength={300} value={paymentForm.note} onChange={(event) => setPaymentForm({ ...paymentForm, note: event.target.value })} /></div>
                                        <div className="col-12"><button type="submit" className="btn btn-primary btn-sm" disabled={paymentSaving}><FaMoneyBillWave className="me-2" />{paymentSaving ? "Recording..." : "Record payment"}</button></div>
                                    </form>}
                                </PermissionGuard>
                                <h6 className="fw-semibold">Payment history</h6>
                                {openingPaidCents > 0 && <div className="border rounded p-3 mb-3">
                                    <p className="small mb-2"><strong>{formatMoney(openingPaidCents / 100, paymentCost.currency)} is already marked paid</strong>, but has no individual payment record. Document the actual bank transfer here to prepare a voucher; this will not increase the paid total.</p>
                                    <PermissionGuard permission="cost.manage">
                                        <button type="button" className="btn btn-sm btn-outline-primary" aria-expanded={documentingPayment} onClick={() => {
                                            setDocumentingPayment((value) => !value);
                                            setExistingPaymentForm({ ...blankPayment(), amount: (openingPaidCents / 100).toFixed(2), paymentDate: "", confirmed: false });
                                            setExistingPaymentError("");
                                        }}>Document existing payment</button>
                                        {documentingPayment && <form className="row g-3 mt-1" onSubmit={documentExistingPayment}>
                                            <div className="col-md-2"><label className="form-label" htmlFor="existing-payment-amount">Amount already paid ({paymentCost.currency})</label>
                                                <input id="existing-payment-amount" className="form-control" type="number" min="0.01" max={openingPaidCents / 100} step="0.01" required value={existingPaymentForm.amount} onChange={(event) => setExistingPaymentForm({ ...existingPaymentForm, amount: event.target.value, confirmed: false })} /></div>
                                            <div className="col-md-2"><label className="form-label" htmlFor="existing-payment-date">Actual date paid</label>
                                                <input id="existing-payment-date" className="form-control" type="date" max={today} required value={existingPaymentForm.paymentDate} onChange={(event) => setExistingPaymentForm({ ...existingPaymentForm, paymentDate: event.target.value, confirmed: false })} /></div>
                                            <div className="col-md-2"><label className="form-label" htmlFor="existing-payment-method">Method</label>
                                                <select id="existing-payment-method" className="form-select" value={existingPaymentForm.method} onChange={(event) => setExistingPaymentForm({ ...existingPaymentForm, method: event.target.value, confirmed: false })}>
                                                    {["Bank transfer", "Cash", "Card", "Other"].map((method) => <option key={method}>{method}</option>)}
                                                </select></div>
                                            <div className="col-md-3"><label className="form-label" htmlFor="existing-payment-reference">Bank / transaction reference</label>
                                                <input id="existing-payment-reference" className="form-control" maxLength={100} required={["Bank transfer", "Card"].includes(existingPaymentForm.method)} value={existingPaymentForm.reference} onChange={(event) => setExistingPaymentForm({ ...existingPaymentForm, reference: event.target.value, confirmed: false })} /></div>
                                            <div className="col-md-3"><label className="form-label" htmlFor="existing-payment-note">Note (optional)</label>
                                                <input id="existing-payment-note" className="form-control" maxLength={300} value={existingPaymentForm.note} onChange={(event) => setExistingPaymentForm({ ...existingPaymentForm, note: event.target.value, confirmed: false })} /></div>
                                            <div className="col-12"><div className="form-check">
                                                <input id="existing-payment-confirm" className="form-check-input" type="checkbox" required checked={existingPaymentForm.confirmed} onChange={(event) => setExistingPaymentForm({ ...existingPaymentForm, confirmed: event.target.checked })} />
                                                <label className="form-check-label" htmlFor="existing-payment-confirm">I checked the actual payment evidence. This amount is already included in the paid total and must not be added again.</label>
                                            </div></div>
                                            {existingPaymentError && <div className="col-12"><div className="alert alert-danger mb-0" role="alert">{existingPaymentError}</div></div>}
                                            <div className="col-12"><button type="submit" className="btn btn-primary btn-sm" disabled={existingPaymentSaving || !existingPaymentForm.confirmed}>{existingPaymentSaving ? "Documenting..." : "Document payment without adding to paid total"}</button></div>
                                        </form>}
                                    </PermissionGuard>
                                </div>}
                                {(paymentCost.paymentHistory || []).length === 0 ? <p className="text-muted small mb-0">No individual payment changes recorded yet.</p> :
                                    <div className="list-group list-group-flush">{paymentCost.paymentHistory.slice().reverse().map((entry) =>
                                        <div className="list-group-item px-0" key={entry._id}>
                                            <div className="d-flex justify-content-between gap-2"><strong className="small">{entry.kind === "payment" ? entry.allocatedFromPaidTotal ? "Documented existing payment" : "Payment" : "Paid total correction"} · {formatMoney(entry.amount, paymentCost.currency)}</strong><span className="small text-muted">{formatRecordedAt(entry.recordedAt)}</span></div>
                                            <div className="small text-muted">{entry.kind === "payment" ? `${formatCalendarDate(entry.paymentDate)} · ${entry.method}` : "Manual correction"} · {entry.recordedByName} · Total after: {formatMoney(entry.paidAmountAfter, paymentCost.currency)}</div>
                                            {entry.reference && <div className="small">Reference: {entry.reference}</div>}
                                            {entry.note && <div className="small">{entry.note}</div>}
                                            {entry.kind === "payment" && <div className="small">Bank match: {entry.reconciledAt
                                                ? `Matched to ${entry.statementReference} by ${entry.reconciledByName} at ${formatRecordedAt(entry.reconciledAt)}` : "To match"}</div>}
                                            {entry.kind === "payment" && <button type="button" className="btn btn-sm btn-outline-primary mt-2 mb-1" onClick={() => setVoucherPayment({ costId: paymentCost._id, paymentId: entry._id })}>
                                                Payment voucher / email{entry.remittanceRevisions?.length > 0 ? ` · r${entry.remittanceRevisions.at(-1).revision}` : ""}
                                            </button>}
                                            {entry.kind === "payment" && <div className="small mt-1">
                                                <span className={entry.supplierAcknowledgement ? "text-success" : "text-warning-emphasis"}>{entry.supplierAcknowledgement ? `Supplier acknowledged · ${formatCalendarDate(entry.supplierAcknowledgement.acknowledgedDate)}` : "Awaiting supplier acknowledgement"}</span>
                                                <button type="button" className="btn btn-sm btn-outline-secondary ms-2" onClick={() => setEvidencePayment({ costId: paymentCost._id, paymentId: entry._id })}>Receipts / acknowledgement</button>
                                            </div>}
                                            {(entry.reconciliationHistory || []).length > 0 && <details className="small"><summary>Match history ({entry.reconciliationHistory.length})</summary>
                                                <ul className="list-unstyled mt-1 mb-0">{entry.reconciliationHistory.map((change) => <li key={change._id}>
                                                    {change.action === "reconciled" ? `Matched to ${change.statementReference}` : `Reopened: ${change.reason}`} · {change.recordedByName} · {formatRecordedAt(change.recordedAt)}
                                                </li>)}</ul></details>}
                                        </div>)}</div>}
                            </div>}
                        </div>
                    </div>
                </>
            )}
            {voucherPayment && <SupplierPaymentVoucherModal key={`${voucherPayment.costId}/${voucherPayment.paymentId}`} {...voucherPayment}
                onClose={() => setVoucherPayment(null)} onSaved={() => setReloadKey((value) => value + 1)} />}
            {evidencePayment && <SupplierPaymentEvidenceModal key={`${evidencePayment.costId}/${evidencePayment.paymentId}`} {...evidencePayment}
                onClose={() => setEvidencePayment(null)} onSaved={() => setReloadKey((value) => value + 1)} />}
            {invoiceCostId && <SupplierInvoicesModal key={invoiceCostId} costId={invoiceCostId}
                onClose={() => setInvoiceCostId("")} onSaved={() => setReloadKey((value) => value + 1)} />}
        </div>
    );
};

export default CostProfit;
