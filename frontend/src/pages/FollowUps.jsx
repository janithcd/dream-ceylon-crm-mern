import { deferRead, useLatestRead } from "../hooks/useLatestRead";
import { formatCalendarDate, toCalendarDateInput, todayCalendarDate } from "../utils/calendarDate";
import { buildWhatsAppFollowUpMessage, buildWhatsAppUrl, getWhatsAppContact } from "../utils/whatsappFollowUp";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
    FaBell,
    FaCheckCircle,
    FaEdit,
    FaExclamationTriangle,
    FaPlus,
    FaSearch,
    FaSyncAlt,
    FaTrash,
    FaWhatsapp,
} from "react-icons/fa";
import api from "../api/axios";
import PermissionGuard from "../components/PermissionGuard";
import { usePermissions } from "../context/usePermissions";

const initialFormState = () => ({
    title: "",
    type: "General",
    inquiry: "",
    quotation: "",
    booking: "",
    assignedTo: "self",
    customerName: "",
    customerContact: "",
    followUpDate: todayCalendarDate(),
    priority: "Medium",
    status: "Pending",
    notes: "",
});

const typeOptions = [
    "General",
    "Inquiry",
    "Quotation",
    "Booking",
    "Payment",
    "Client Call",
    "WhatsApp",
    "Email",
];

const priorityOptions = ["Low", "Medium", "High", "Urgent"];

const statusOptions = ["Pending", "Completed", "Cancelled"];

const dateFilterOptions = [
    {
        label: "All",
        value: "",
    },
    {
        label: "Today",
        value: "today",
    },
    {
        label: "Due now",
        value: "due",
    },
    {
        label: "Overdue",
        value: "overdue",
    },
    {
        label: "Upcoming",
        value: "upcoming",
    },
];


const getIdValue = (value) => {
    if (!value) {
        return "";
    }

    if (typeof value === "string") {
        return value;
    }

    return value._id || "";
};

const getPriorityBadgeClass = (priority) => {
    switch (priority) {
        case "Urgent":
            return "text-bg-danger";
        case "High":
            return "text-bg-warning";
        case "Medium":
            return "text-bg-primary";
        case "Low":
            return "text-bg-secondary";
        default:
            return "text-bg-secondary";
    }
};

const getStatusBadgeClass = (status) => {
    switch (status) {
        case "Completed":
            return "text-bg-success";
        case "Cancelled":
            return "text-bg-danger";
        case "Pending":
            return "text-bg-warning";
        default:
            return "text-bg-secondary";
    }
};

const getDateStatus = (followUpDate, status) => {
    if (status !== "Pending") {
        return {
            label: status,
            className: status === "Completed" ? "text-success" : "text-danger",
        };
    }

    const today = todayCalendarDate();
    const date = toCalendarDateInput(followUpDate);

    if (date < today) {
        return {
            label: "Overdue",
            className: "text-danger",
        };
    }

    if (date === today) {
        return {
            label: "Today",
            className: "text-success",
        };
    }

    return {
        label: "Upcoming",
        className: "text-muted",
    };
};

const SummaryCard = ({ title, value, subtitle, icon, variant = "success" }) => {
    return (
        <div className="stat-card h-100">
            <div>
                <p className="text-muted mb-1">{title}</p>
                <h3 className={`fw-bold mb-1 text-${variant}`}>{value}</h3>
                <small className="text-muted">{subtitle}</small>
            </div>

            <div className="stat-icon">{icon}</div>
        </div>
    );
};

const FollowUps = () => {
    const [searchParams] = useSearchParams();
    const { admin } = usePermissions();

    const inquiryParam = searchParams.get("inquiry");
    const quotationParam = searchParams.get("quotation");
    const bookingParam = searchParams.get("booking");

    const prefillKey = `${inquiryParam || ""}|${quotationParam || ""}|${
        bookingParam || ""
    }`;

    const [appliedPrefillKey, setAppliedPrefillKey] = useState("");

    const [followUps, setFollowUps] = useState([]);
    const [summary, setSummary] = useState({
        totalPending: 0,
        today: 0,
        overdue: 0,
        upcoming: 0,
        completed: 0,
        urgent: 0,
    });

    const [inquiries, setInquiries] = useState([]);
    const [quotations, setQuotations] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [assignees, setAssignees] = useState([]);
    const [assigneeError, setAssigneeError] = useState("");

    const [formData, setFormData] = useState(initialFormState);
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState(null);

    const [searchInput, setSearchInput] = useState("");
    const [keyword, setKeyword] = useState("");
    const [status, setStatus] = useState("");
    const [priority, setPriority] = useState("");
    const [type, setType] = useState("");
    const [dateFilter, setDateFilter] = useState(() =>
        ["today", "due", "overdue", "upcoming"].includes(searchParams.get("dateFilter"))
            ? searchParams.get("dateFilter") : ""
    );
    const [owner, setOwner] = useState(() =>
        ["mine", "unassigned", "attention"].includes(searchParams.get("owner"))
            ? searchParams.get("owner") : "all"
    );

    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalFollowUps, setTotalFollowUps] = useState(0);

    const [loading, setLoading] = useState(false);
    const [formLoading, setFormLoading] = useState(false);
    const [completeLoadingId, setCompleteLoadingId] = useState("");
    const [deleteLoadingId, setDeleteLoadingId] = useState("");

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [whatsAppDraft, setWhatsAppDraft] = useState(null);
    const [whatsAppError, setWhatsAppError] = useState("");

    const selectedLinkType = useMemo(() => {
        if (formData.inquiry) {
            return "Inquiry";
        }

        if (formData.quotation) {
            return "Quotation";
        }

        if (formData.booking) {
            return "Booking";
        }

        return "";
    }, [formData.inquiry, formData.quotation, formData.booking]);

    const [beginSummaryRead, cancelSummaryRead] = useLatestRead();
    const fetchSummary = useCallback(async () => {
        const signal = beginSummaryRead();
        try {
            const response = await api.get("/follow-ups/summary", { signal,
                params: { owner },
            });
            if (signal.aborted) return;
            setSummary(response.data || {});
        } catch (err) {
            if (signal.aborted) return;
            console.error("Failed to load follow-up summary", err);
        }
    }, [owner, beginSummaryRead]);

    const [beginFollowUpsRead, cancelFollowUpsRead] = useLatestRead();
    const fetchFollowUps = useCallback(async () => {
        const signal = beginFollowUpsRead();
        try {
            setLoading(true);
            setError("");

            const params = {
                page,
                limit: 10,
                owner,
            };

            if (keyword) {
                params.keyword = keyword;
            }

            if (status) {
                params.status = status;
            }

            if (priority) {
                params.priority = priority;
            }

            if (type) {
                params.type = type;
            }

            if (dateFilter) {
                params.dateFilter = dateFilter;
            }

            const response = await api.get("/follow-ups", { signal, params });
            if (signal.aborted) return;

            setFollowUps(response.data.followUps || []);
            setTotalPages(response.data.totalPages || 1);
            setTotalFollowUps(response.data.totalFollowUps || 0);
        } catch (err) {
            if (signal.aborted) return;
            setError(
                err.response?.data?.message ||
                err.response?.data?.error ||
                "Failed to load follow-ups."
            );
        } finally {
            if (!signal.aborted) {
                setLoading(false);
            }
        }
    }, [page, keyword, status, priority, type, dateFilter, owner, beginFollowUpsRead]);

    const [beginInquiriesRead, cancelInquiriesRead] = useLatestRead();
    const fetchInquiries = useCallback(async () => {
        const signal = beginInquiriesRead();
        try {
            const response = await api.get("/inquiries", { signal,
                params: {
                    limit: 100,
                },
            });
            if (signal.aborted) return;

            setInquiries(response.data.inquiries || []);
        } catch (err) {
            if (signal.aborted) return;
            console.error("Failed to load inquiries", err);
        }
    }, [beginInquiriesRead]);

    const [beginQuotationsRead, cancelQuotationsRead] = useLatestRead();
    const fetchQuotations = useCallback(async () => {
        const signal = beginQuotationsRead();
        try {
            const response = await api.get("/quotations", { signal,
                params: {
                    limit: 100,
                },
            });
            if (signal.aborted) return;

            setQuotations(response.data.quotations || []);
        } catch (err) {
            if (signal.aborted) return;
            console.error("Failed to load quotations", err);
        }
    }, [beginQuotationsRead]);

    const [beginBookingsRead, cancelBookingsRead] = useLatestRead();
    const fetchBookings = useCallback(async () => {
        const signal = beginBookingsRead();
        try {
            const response = await api.get("/bookings", { signal,
                params: {
                    limit: 100,
                },
            });
            if (signal.aborted) return;

            setBookings(response.data.bookings || []);
        } catch (err) {
            if (signal.aborted) return;
            console.error("Failed to load bookings", err);
        }
    }, [beginBookingsRead]);

    const [beginAssigneesRead, cancelAssigneesRead] = useLatestRead();
    const fetchAssignees = useCallback(async () => {
        const signal = beginAssigneesRead();
        try {
            const response = await api.get("/follow-ups/assignees", { signal });
            if (signal.aborted) return;
            setAssignees(response.data.admins || []);
            setAssigneeError("");
        } catch (err) {
            if (signal.aborted) return;
            setAssigneeError(err.response?.data?.message || "Could not load staff owners.");
        }
    }, [beginAssigneesRead]);

    useEffect(() => {
        const cancels = [deferRead(fetchInquiries, cancelInquiriesRead), deferRead(fetchQuotations, cancelQuotationsRead), deferRead(fetchBookings, cancelBookingsRead), deferRead(fetchAssignees, cancelAssigneesRead)];
        return () => cancels.forEach((cancel) => cancel());
    }, [fetchInquiries, fetchQuotations, fetchBookings, fetchAssignees, cancelInquiriesRead, cancelQuotationsRead, cancelBookingsRead, cancelAssigneesRead]);

    useEffect(() => {
        const cancelList = deferRead(fetchFollowUps, cancelFollowUpsRead);
        const cancelSummary = deferRead(fetchSummary, cancelSummaryRead);
        return () => { cancelList(); cancelSummary(); };
    }, [fetchFollowUps, fetchSummary, cancelFollowUpsRead, cancelSummaryRead]);

    const prefillReady = inquiryParam ? inquiries.length > 0 : quotationParam ? quotations.length > 0 : bookingParam ? bookings.length > 0 : false;
    if (prefillReady && appliedPrefillKey !== prefillKey) {
        if (inquiryParam) {
            const selectedInquiry = inquiries.find(
                (item) => item._id === inquiryParam
            );


            setEditingId(null);
            setShowForm(true);

            setFormData({
                ...initialFormState(),
                title: selectedInquiry
                    ? `Follow up with ${selectedInquiry.fullName}`
                    : "Follow up inquiry",
                type: "Inquiry",
                inquiry: inquiryParam,
                quotation: "",
                booking: "",
                customerName: selectedInquiry?.fullName || "",
                customerContact:
                    selectedInquiry?.whatsappNumber || selectedInquiry?.email || "",
                followUpDate: todayCalendarDate(),
                priority: "Medium",
                status: "Pending",
                notes: selectedInquiry?.message
                    ? `Inquiry message: ${selectedInquiry.message}`
                    : "",
            });

            setAppliedPrefillKey(prefillKey);
        } else if (quotationParam) {
            const selectedQuotation = quotations.find(
                (item) => item._id === quotationParam
            );


            setEditingId(null);
            setShowForm(true);

            setFormData({
                ...initialFormState(),
                title: selectedQuotation
                    ? `Follow up quotation ${selectedQuotation.quotationNo}`
                    : "Follow up quotation",
                type: "Quotation",
                inquiry: "",
                quotation: quotationParam,
                booking: "",
                customerName:
                    selectedQuotation?.clientName ||
                    selectedQuotation?.inquiry?.fullName ||
                    "",
                customerContact:
                    selectedQuotation?.inquiry?.whatsappNumber ||
                    selectedQuotation?.inquiry?.email ||
                    "",
                followUpDate: todayCalendarDate(),
                priority: "High",
                status: "Pending",
                notes: selectedQuotation?.tourTitle
                    ? `Quotation follow-up for: ${selectedQuotation.tourTitle}`
                    : "",
            });

            setAppliedPrefillKey(prefillKey);
        } else if (bookingParam) {
            const selectedBooking = bookings.find((item) => item._id === bookingParam);


            setEditingId(null);
            setShowForm(true);

            setFormData({
                ...initialFormState(),
                title: selectedBooking
                    ? `Follow up booking ${selectedBooking.bookingCode}`
                    : "Follow up booking",
                type: "Booking",
                inquiry: "",
                quotation: "",
                booking: bookingParam,
                customerName: selectedBooking?.customer?.fullName || "",
                customerContact:
                    selectedBooking?.customer?.whatsappNumber ||
                    selectedBooking?.customer?.email ||
                    "",
                followUpDate: todayCalendarDate(),
                priority: "High",
                status: "Pending",
                notes: selectedBooking
                    ? `Booking follow-up for ${selectedBooking.bookingCode}`
                    : "",
            });

            setAppliedPrefillKey(prefillKey);
        }
    }

    const resetForm = () => {
        setFormData(initialFormState());
        setEditingId(null);
        setShowForm(false);
    };

    const refreshAll = () => {
        fetchFollowUps();
        fetchSummary();
    };

    const handleChange = (e) => {
        const { name, value } = e.target;

        setFormData((prev) => ({
            ...prev,
            [name]: value,
        }));
    };

    const handleInquirySelect = (e) => {
        const inquiryId = e.target.value;
        const selectedInquiry = inquiries.find((item) => item._id === inquiryId);

        setFormData((prev) => ({
            ...prev,
            inquiry: inquiryId,
            quotation: "",
            booking: "",
            type: inquiryId ? "Inquiry" : prev.type,
            customerName: selectedInquiry?.fullName || prev.customerName,
            customerContact:
                selectedInquiry?.whatsappNumber ||
                selectedInquiry?.email ||
                prev.customerContact,
        }));
    };

    const handleQuotationSelect = (e) => {
        const quotationId = e.target.value;
        const selectedQuotation = quotations.find((item) => item._id === quotationId);

        setFormData((prev) => ({
            ...prev,
            inquiry: "",
            quotation: quotationId,
            booking: "",
            type: quotationId ? "Quotation" : prev.type,
            customerName:
                selectedQuotation?.clientName ||
                selectedQuotation?.inquiry?.fullName ||
                prev.customerName,
            customerContact:
                selectedQuotation?.inquiry?.whatsappNumber ||
                selectedQuotation?.inquiry?.email ||
                prev.customerContact,
        }));
    };

    const handleBookingSelect = (e) => {
        const bookingId = e.target.value;
        const selectedBooking = bookings.find((item) => item._id === bookingId);

        setFormData((prev) => ({
            ...prev,
            inquiry: "",
            quotation: "",
            booking: bookingId,
            type: bookingId ? "Booking" : prev.type,
            customerName: selectedBooking?.customer?.fullName || prev.customerName,
            customerContact:
                selectedBooking?.customer?.whatsappNumber ||
                selectedBooking?.customer?.email ||
                prev.customerContact,
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        try {
            setFormLoading(true);
            setError("");
            setSuccess("");

            const payload = {
                ...formData,
                ...(formData.assignedTo === "self" ? { assignedTo: undefined } : {
                    assignedTo: formData.assignedTo || null,
                }),
                inquiry: formData.inquiry || null,
                quotation: formData.quotation || null,
                booking: formData.booking || null,
            };

            if (editingId) {
                await api.put(`/follow-ups/${editingId}`, payload);
                setSuccess("Follow-up updated successfully.");
            } else {
                await api.post("/follow-ups", payload);
                setSuccess("Follow-up created successfully.");
            }

            resetForm();
            refreshAll();
        } catch (err) {
            setError(
                err.response?.data?.message ||
                err.response?.data?.error ||
                "Failed to save follow-up."
            );
        } finally {
            setFormLoading(false);
        }
    };

    const handleEdit = (followUp) => {
        setEditingId(followUp._id);

        setFormData({
            title: followUp.title || "",
            type: followUp.type || "General",
            inquiry: getIdValue(followUp.inquiry),
            quotation: getIdValue(followUp.quotation),
            booking: getIdValue(followUp.booking),
            assignedTo: getIdValue(followUp.assignedTo),
            customerName: followUp.customerName || "",
            customerContact: followUp.customerContact || "",
            followUpDate: toCalendarDateInput(followUp.followUpDate),
            priority: followUp.priority || "Medium",
            status: followUp.status || "Pending",
            notes: followUp.notes || "",
        });

        setShowForm(true);
        window.scrollTo({
            top: 0,
            behavior: "smooth",
        });
    };

    const handleComplete = async (followUp) => {
        const confirmComplete = window.confirm("Mark this follow-up as completed?");

        if (!confirmComplete) {
            return;
        }

        try {
            setCompleteLoadingId(followUp._id);
            setError("");
            setSuccess("");

            await api.patch(`/follow-ups/${followUp._id}/complete`, {
                notes: followUp.notes,
            });

            setSuccess("Follow-up marked as completed.");
            refreshAll();
        } catch (err) {
            setError(
                err.response?.data?.message ||
                err.response?.data?.error ||
                "Failed to complete follow-up."
            );
        } finally {
            setCompleteLoadingId("");
        }
    };

    const openWhatsAppDraft = (followUp) => {
        setWhatsAppError("");
        setWhatsAppDraft({
            number: getWhatsAppContact(followUp),
            message: buildWhatsAppFollowUpMessage(followUp),
        });
    };

    const handleOpenWhatsApp = (event) => {
        event.preventDefault();

        const url = buildWhatsAppUrl(whatsAppDraft.number, whatsAppDraft.message);
        if (!url) {
            setWhatsAppError("Enter a valid international number with country code and a message.");
            return;
        }

        window.open(url, "_blank", "noopener,noreferrer");
        setWhatsAppDraft(null);
    };

    const handleDelete = async (followUpId) => {
        const confirmDelete = window.confirm(
            "Are you sure you want to delete this follow-up?"
        );

        if (!confirmDelete) {
            return;
        }

        try {
            setDeleteLoadingId(followUpId);
            setError("");
            setSuccess("");

            await api.delete(`/follow-ups/${followUpId}`);

            setSuccess("Follow-up deleted successfully.");
            refreshAll();
        } catch (err) {
            setError(
                err.response?.data?.message ||
                err.response?.data?.error ||
                "Failed to delete follow-up."
            );
        } finally {
            setDeleteLoadingId("");
        }
    };

    const handleSearch = (e) => {
        e.preventDefault();
        setPage(1);
        setKeyword(searchInput.trim());
    };

    const clearFilters = () => {
        setSearchInput("");
        setKeyword("");
        setStatus("");
        setPriority("");
        setType("");
        setDateFilter("");
        setOwner("all");
        setPage(1);
    };

    return (
        <div>
            <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-3">
                <div>
                    <h2 className="fw-bold mb-1">Follow-Up Reminders</h2>
                    <p className="text-muted mb-0">
                        Track client follow-ups, quotation reminders, booking confirmations,
                        and payment reminders.
                    </p>
                </div>

                <div className="d-flex gap-2">
                    <button className="btn btn-outline-success" onClick={refreshAll}>
                        <FaSyncAlt className="me-2" />
                        Refresh
                    </button>

                    <PermissionGuard permission="followUp.manage">
                        <button
                            className="btn btn-primary"
                            onClick={() => {
                                setShowForm((prev) => !prev);
                                setEditingId(null);
                                setFormData(initialFormState());
                            }}
                        >
                            <FaPlus className="me-2" />
                            Add Follow-Up
                        </button>
                    </PermissionGuard>
                </div>
            </div>

            <div className="row g-4 mb-4">
                <div className="col-xl-2 col-md-4 col-sm-6">
                    <SummaryCard
                        title="Today"
                        value={summary.today || 0}
                        subtitle="pending today"
                        icon={<FaBell />}
                        variant="success"
                    />
                </div>

                <div className="col-xl-2 col-md-4 col-sm-6">
                    <SummaryCard
                        title="Overdue"
                        value={summary.overdue || 0}
                        subtitle="need attention"
                        icon={<FaExclamationTriangle />}
                        variant="danger"
                    />
                </div>

                <div className="col-xl-2 col-md-4 col-sm-6">
                    <SummaryCard
                        title="Upcoming"
                        value={summary.upcoming || 0}
                        subtitle="future reminders"
                        icon={<FaBell />}
                        variant="primary"
                    />
                </div>

                <div className="col-xl-2 col-md-4 col-sm-6">
                    <SummaryCard
                        title="Urgent"
                        value={summary.urgent || 0}
                        subtitle="urgent pending"
                        icon={<FaExclamationTriangle />}
                        variant="warning"
                    />
                </div>

                <div className="col-xl-2 col-md-4 col-sm-6">
                    <SummaryCard
                        title="Pending"
                        value={summary.totalPending || 0}
                        subtitle="all pending"
                        icon={<FaBell />}
                        variant="secondary"
                    />
                </div>

                <div className="col-xl-2 col-md-4 col-sm-6">
                    <SummaryCard
                        title="Completed"
                        value={summary.completed || 0}
                        subtitle="finished"
                        icon={<FaCheckCircle />}
                        variant="success"
                    />
                </div>
            </div>

            <div className="d-flex align-items-center flex-wrap gap-2 mb-3">
                <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => {
                    setOwner("mine");
                    setDateFilter("due");
                    setStatus("Pending");
                    setPage(1);
                }}>My due work</button>
                <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => {
                    setOwner("unassigned");
                    setDateFilter("due");
                    setStatus("Pending");
                    setPage(1);
                }}>Unassigned due work</button>
                <small className="text-muted">Summary cards reflect the selected owner. Due dates use Sri Lanka time.</small>
            </div>

            {error && <div className="alert alert-danger">{error}</div>}
            {assigneeError && <div className="alert alert-warning">{assigneeError}</div>}
            {success && <div className="alert alert-success">{success}</div>}

            {showForm && (
                <div className="card border-0 shadow-sm rounded-4 mb-4">
                    <div className="card-body">
                        <h5 className="fw-bold mb-3">
                            {editingId ? "Edit Follow-Up" : "Add New Follow-Up"}
                        </h5>

                        <form onSubmit={handleSubmit}>
                            <div className="row g-3">
                                <div className="col-12 col-lg-8">
                                    <label className="form-label fw-semibold">Title</label>
                                    <input
                                        type="text"
                                        name="title"
                                        className="form-control"
                                        value={formData.title}
                                        onChange={handleChange}
                                        placeholder="Example: Follow up quotation acceptance"
                                        required
                                    />
                                </div>

                                <div className="col-12 col-lg-4">
                                    <label className="form-label fw-semibold">Type</label>
                                    <select
                                        name="type"
                                        className="form-select"
                                        value={formData.type}
                                        onChange={handleChange}
                                    >
                                        {typeOptions.map((item) => (
                                            <option key={item} value={item}>
                                                {item}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="col-12">
                                    <h6 className="fw-bold mt-2 mb-0">Link With CRM Record</h6>
                                    <small className="text-muted">
                                        Select one record type only. Customer details will auto-fill.
                                    </small>
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">Inquiry</label>
                                    <select
                                        className="form-select"
                                        value={formData.inquiry}
                                        onChange={handleInquirySelect}
                                    >
                                        <option value="">No inquiry selected</option>
                                        {inquiries.map((inquiry) => (
                                            <option key={inquiry._id} value={inquiry._id}>
                                                {inquiry.fullName} - {inquiry.country} -{" "}
                                                {inquiry.status}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">Quotation</label>
                                    <select
                                        className="form-select"
                                        value={formData.quotation}
                                        onChange={handleQuotationSelect}
                                    >
                                        <option value="">No quotation selected</option>
                                        {quotations.map((quotation) => (
                                            <option key={quotation._id} value={quotation._id}>
                                                {quotation.quotationNo} -{" "}
                                                {quotation.clientName || "Client"} - {quotation.status}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">Booking</label>
                                    <select
                                        className="form-select"
                                        value={formData.booking}
                                        onChange={handleBookingSelect}
                                    >
                                        <option value="">No booking selected</option>
                                        {bookings.map((booking) => (
                                            <option key={booking._id} value={booking._id}>
                                                {booking.bookingCode} -{" "}
                                                {booking.customer?.fullName || "Client"} -{" "}
                                                {booking.bookingStatus}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                {selectedLinkType && (
                                    <div className="col-12">
                                        <div className="alert alert-info py-2 mb-0">
                                            Linked with: <strong>{selectedLinkType}</strong>
                                        </div>
                                    </div>
                                )}

                                <div className="col-12">
                                    <h6 className="fw-bold mt-2 mb-0">Customer Details</h6>
                                </div>

                                <div className="col-12 col-md-6">
                                    <label className="form-label fw-semibold">
                                        Customer Name
                                    </label>
                                    <input
                                        type="text"
                                        name="customerName"
                                        className="form-control"
                                        value={formData.customerName}
                                        onChange={handleChange}
                                        placeholder="Client name"
                                    />
                                </div>

                                <div className="col-12 col-md-6">
                                    <label className="form-label fw-semibold">
                                        Customer Contact
                                    </label>
                                    <input
                                        type="text"
                                        name="customerContact"
                                        className="form-control"
                                        value={formData.customerContact}
                                        onChange={handleChange}
                                        placeholder="WhatsApp or email"
                                    />
                                </div>

                                <div className="col-12">
                                    <h6 className="fw-bold mt-2 mb-0">Reminder Details</h6>
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">
                                        Follow-Up Date
                                    </label>
                                    <input
                                        type="date"
                                        name="followUpDate"
                                        className="form-control"
                                        value={formData.followUpDate}
                                        onChange={handleChange}
                                        required
                                    />
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">Priority</label>
                                    <select
                                        name="priority"
                                        className="form-select"
                                        value={formData.priority}
                                        onChange={handleChange}
                                    >
                                        {priorityOptions.map((item) => (
                                            <option key={item} value={item}>
                                                {item}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">Status</label>
                                    <select
                                        name="status"
                                        className="form-select"
                                        value={formData.status}
                                        onChange={handleChange}
                                    >
                                        {statusOptions.map((item) => (
                                            <option key={item} value={item}>
                                                {item}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold" htmlFor="follow-up-owner">Owner</label>
                                    <select id="follow-up-owner" name="assignedTo" className="form-select"
                                        value={formData.assignedTo} onChange={handleChange}>
                                        {!editingId && <option value="self">Me ({admin?.name || "signed-in staff"})</option>}
                                        <option value="">Unassigned</option>
                                        {formData.assignedTo && formData.assignedTo !== "self" &&
                                            !assignees.some((person) => person._id === formData.assignedTo) && (
                                                <option value={formData.assignedTo}>Current owner (inactive or unavailable)</option>
                                            )}
                                        {assignees.map((person) => (
                                            <option key={person._id} value={person._id}>{person.name} · {person.role}</option>
                                        ))}
                                    </select>
                                    <small className="text-muted">Only active staff who can manage follow-ups can be assigned.</small>
                                </div>

                                <div className="col-12">
                                    <label className="form-label fw-semibold">Notes</label>
                                    <textarea
                                        name="notes"
                                        className="form-control"
                                        rows="3"
                                        value={formData.notes}
                                        onChange={handleChange}
                                        placeholder="Example: Client said they will confirm after discussing with family."
                                    ></textarea>
                                </div>
                            </div>

                            <div className="d-flex gap-2 mt-4">
                                <PermissionGuard permission="followUp.manage">
                                    <button
                                        type="submit"
                                        className="btn btn-primary"
                                        disabled={formLoading}
                                    >
                                        {formLoading
                                            ? "Saving..."
                                            : editingId
                                                ? "Update Follow-Up"
                                                : "Save Follow-Up"}
                                    </button>
                                </PermissionGuard>

                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={resetForm}
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <div className="card border-0 shadow-sm rounded-4">
                <div className="card-body">
                    <div className="row g-3 mb-4">
                        <div className="col-12 col-lg-4">
                            <form onSubmit={handleSearch}>
                                <div className="input-group">
                                    <input
                                        type="text"
                                        className="form-control"
                                        placeholder="Search title, client, contact, notes..."
                                        value={searchInput}
                                        onChange={(e) => setSearchInput(e.target.value)}
                                    />
                                    <button className="btn btn-primary" type="submit">
                                        <FaSearch />
                                    </button>
                                </div>
                            </form>
                        </div>

                        <div className="col-12 col-md-4 col-lg-2">
                            <select className="form-select" aria-label="Filter follow-up owner"
                                value={owner} onChange={(e) => { setOwner(e.target.value); setPage(1); }}>
                                <option value="all">All owners</option>
                                <option value="mine">Mine</option>
                                <option value="unassigned">Unassigned</option>
                                <option value="attention">Mine + unassigned</option>
                                {assignees.map((person) => (
                                    <option key={person._id} value={person._id}>{person.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="col-12 col-md-3 col-lg-2">
                            <select
                                className="form-select"
                                value={dateFilter}
                                onChange={(e) => {
                                    setPage(1);
                                    setDateFilter(e.target.value);
                                }}
                            >
                                {dateFilterOptions.map((item) => (
                                    <option key={item.value || "all"} value={item.value}>
                                        {item.label}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="col-12 col-md-3 col-lg-2">
                            <select
                                className="form-select"
                                value={status}
                                onChange={(e) => {
                                    setPage(1);
                                    setStatus(e.target.value);
                                }}
                            >
                                <option value="">All Status</option>
                                {statusOptions.map((item) => (
                                    <option key={item} value={item}>
                                        {item}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="col-12 col-md-3 col-lg-2">
                            <select
                                className="form-select"
                                value={priority}
                                onChange={(e) => {
                                    setPage(1);
                                    setPriority(e.target.value);
                                }}
                            >
                                <option value="">All Priority</option>
                                {priorityOptions.map((item) => (
                                    <option key={item} value={item}>
                                        {item}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="col-12 col-md-3 col-lg-1">
                            <select
                                className="form-select"
                                value={type}
                                onChange={(e) => {
                                    setPage(1);
                                    setType(e.target.value);
                                }}
                            >
                                <option value="">All Type</option>
                                {typeOptions.map((item) => (
                                    <option key={item} value={item}>
                                        {item}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="col-12 col-lg-1">
                            <button
                                className="btn btn-outline-secondary w-100"
                                onClick={clearFilters}
                            >
                                Clear
                            </button>
                        </div>
                    </div>

                    <div className="d-flex justify-content-between align-items-center mb-3">
                        <h5 className="fw-bold mb-0">Follow-Up List</h5>
                        <small className="text-muted">
                            Total: {totalFollowUps} reminders
                        </small>
                    </div>

                    {loading ? (
                        <p className="text-muted">Loading follow-ups...</p>
                    ) : followUps.length === 0 ? (
                        <div className="text-center py-5 border rounded-4">
                            <FaBell className="text-muted mb-3" size={32} />
                            <h6 className="fw-bold">No follow-ups found</h6>
                            <p className="text-muted mb-0">
                                Add a reminder to follow up with clients.
                            </p>
                        </div>
                    ) : (
                        <div className="table-responsive">
                            <table className="table align-middle">
                                <thead>
                                <tr>
                                    <th>Reminder</th>
                                    <th>Client</th>
                                    <th>Owner</th>
                                    <th>Date</th>
                                    <th>Type</th>
                                    <th>Priority</th>
                                    <th>Status</th>
                                    <th>Linked Record</th>
                                    <th className="text-end">Actions</th>
                                </tr>
                                </thead>

                                <tbody>
                                {followUps.map((followUp) => {
                                    const dateStatus = getDateStatus(
                                        followUp.followUpDate,
                                        followUp.status
                                    );

                                    return (
                                        <tr key={followUp._id}>
                                            <td>
                                                <h6 className="mb-1">{followUp.title}</h6>
                                                {followUp.notes && (
                                                    <small className="text-muted">
                                                        {followUp.notes}
                                                    </small>
                                                )}
                                            </td>

                                            <td>
                                                <h6 className="mb-1">
                                                    {followUp.customerName || "-"}
                                                </h6>
                                                <small className="text-muted">
                                                    {followUp.customerContact || "-"}
                                                </small>
                                            </td>

                                            <td>
                                                {followUp.assignedTo?.name || "Unassigned"}
                                                {followUp.assignedTo?.status === "Inactive" && (
                                                    <small className="d-block text-warning">Inactive</small>
                                                )}
                                            </td>

                                            <td>
                                                <strong>{formatCalendarDate(followUp.followUpDate)}</strong>
                                                <br />
                                                <small className={dateStatus.className}>
                                                    {dateStatus.label}
                                                </small>
                                            </td>

                                            <td>{followUp.type}</td>

                                            <td>
                          <span
                              className={`badge ${getPriorityBadgeClass(
                                  followUp.priority
                              )}`}
                          >
                            {followUp.priority}
                          </span>
                                            </td>

                                            <td>
                          <span
                              className={`badge ${getStatusBadgeClass(
                                  followUp.status
                              )}`}
                          >
                            {followUp.status}
                          </span>
                                            </td>

                                            <td>
                                                {followUp.inquiry && (
                                                    <small className="d-block">
                                                        Inquiry: {followUp.inquiry.fullName}
                                                    </small>
                                                )}

                                                {followUp.quotation && (
                                                    <small className="d-block">
                                                        Quotation: {followUp.quotation.quotationNo}
                                                    </small>
                                                )}

                                                {followUp.booking && (
                                                    <small className="d-block">
                                                        Booking: {followUp.booking.bookingCode}
                                                    </small>
                                                )}

                                                {!followUp.inquiry &&
                                                    !followUp.quotation &&
                                                    !followUp.booking && (
                                                        <small className="text-muted">General</small>
                                                    )}
                                            </td>

                                            <td className="text-end">
                                                <div className="d-flex justify-content-end gap-2">
                                                    {followUp.status === "Pending" && (
                                                        <PermissionGuard permission="followUp.manage">
                                                            <button
                                                                type="button"
                                                                className="btn btn-sm btn-outline-success"
                                                                onClick={() => openWhatsAppDraft(followUp)}
                                                                title="Prepare WhatsApp follow-up"
                                                                aria-label={`Prepare WhatsApp follow-up for ${followUp.customerName || followUp.title}`}
                                                            >
                                                                <FaWhatsapp />
                                                            </button>
                                                        </PermissionGuard>
                                                    )}

                                                    {followUp.status === "Pending" && (
                                                        <PermissionGuard permission="followUp.manage">
                                                            <button
                                                                className="btn btn-sm btn-outline-success"
                                                                onClick={() => handleComplete(followUp)}
                                                                disabled={completeLoadingId === followUp._id}
                                                                title="Mark completed"
                                                            >
                                                                <FaCheckCircle />
                                                            </button>
                                                        </PermissionGuard>
                                                    )}

                                                    <PermissionGuard permission="followUp.manage">
                                                        <button
                                                            className="btn btn-sm btn-outline-primary"
                                                            onClick={() => handleEdit(followUp)}
                                                            title="Edit follow-up"
                                                        >
                                                            <FaEdit />
                                                        </button>
                                                    </PermissionGuard>

                                                    <PermissionGuard permission="followUp.manage">
                                                        <button
                                                            className="btn btn-sm btn-outline-danger"
                                                            onClick={() => handleDelete(followUp._id)}
                                                            disabled={deleteLoadingId === followUp._id}
                                                            title="Delete follow-up"
                                                        >
                                                            <FaTrash />
                                                        </button>
                                                    </PermissionGuard>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div className="d-flex justify-content-between align-items-center mt-4">
                        <button
                            className="btn btn-outline-secondary btn-sm"
                            disabled={page <= 1}
                            onClick={() => setPage((prev) => prev - 1)}
                        >
                            Previous
                        </button>

                        <small className="text-muted">
                            Page {page} of {totalPages}
                        </small>

                        <button
                            className="btn btn-outline-secondary btn-sm"
                            disabled={page >= totalPages}
                            onClick={() => setPage((prev) => prev + 1)}
                        >
                            Next
                        </button>
                    </div>
                </div>
            </div>

            {whatsAppDraft && (
                <>
                    <div className="modal fade show d-block" tabIndex="-1" role="dialog" aria-modal="true" aria-labelledby="whatsapp-followup-title">
                        <div className="modal-dialog modal-dialog-centered">
                            <form className="modal-content" onSubmit={handleOpenWhatsApp}>
                                <div className="modal-header">
                                    <h5 id="whatsapp-followup-title" className="modal-title">Prepare WhatsApp follow-up</h5>
                                    <button type="button" className="btn-close" aria-label="Close" onClick={() => setWhatsAppDraft(null)} />
                                </div>
                                <div className="modal-body">
                                    <p className="text-muted mb-3">Review the recipient and message. WhatsApp will open with a draft for you to send.</p>
                                    <label className="form-label fw-semibold" htmlFor="whatsapp-followup-number">Client number</label>
                                    <input
                                        id="whatsapp-followup-number"
                                        type="tel"
                                        className="form-control"
                                        autoFocus
                                        value={whatsAppDraft.number}
                                        onChange={(event) => {
                                            setWhatsAppDraft((draft) => ({ ...draft, number: event.target.value }));
                                            setWhatsAppError("");
                                        }}
                                        placeholder="+94 77 123 4567"
                                    />
                                    <small className="text-muted d-block mt-1 mb-3">Use the full international number with country code. Add one if the contact is missing or starts with a local 0.</small>
                                    <label className="form-label fw-semibold" htmlFor="whatsapp-followup-message">Message</label>
                                    <textarea
                                        id="whatsapp-followup-message"
                                        className="form-control"
                                        rows="5"
                                        value={whatsAppDraft.message}
                                        onChange={(event) => {
                                            setWhatsAppDraft((draft) => ({ ...draft, message: event.target.value }));
                                            setWhatsAppError("");
                                        }}
                                    />
                                    {whatsAppError && <div className="alert alert-danger mt-3 mb-0" role="alert">{whatsAppError}</div>}
                                </div>
                                <div className="modal-footer">
                                    <button type="button" className="btn btn-outline-secondary" onClick={() => setWhatsAppDraft(null)}>Cancel</button>
                                    <button type="submit" className="btn btn-success"><FaWhatsapp className="me-2" />Open WhatsApp</button>
                                </div>
                            </form>
                        </div>
                    </div>
                    <div className="modal-backdrop fade show" />
                </>
            )}
        </div>
    );
};

export default FollowUps;
