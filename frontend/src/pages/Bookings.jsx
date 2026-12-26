import { deferRead, useLatestRead } from "../hooks/useLatestRead";
import { formatCalendarDate, toCalendarDateInput, todayCalendarDate } from "../utils/calendarDate";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
    FaBell,
    FaCar,
    FaCoins,
    FaClipboardCheck,
    FaEdit,
    FaFileCsv,
    FaFileInvoiceDollar,
    FaHotel,
    FaLifeRing,
    FaHistory,
    FaMapMarkedAlt,
    FaPlus,
    FaPrint,
    FaSearch,
    FaTrash,
    FaUsers,
    FaWallet,
} from "react-icons/fa";
import api from "../api/axios";
import BookingPaymentsModal from "../components/BookingPaymentsModal";
import BookingPreparationModal from "../components/BookingPreparationModal";
import BookingHotelsModal from "../components/BookingHotelsModal";
import HotelSupplierEmailModal from "../components/HotelSupplierEmailModal";
import BookingItineraryModal from "../components/BookingItineraryModal";
import GuestTravelPackModal from "../components/GuestTravelPackModal";
import BookingActivityModal from "../components/BookingActivityModal";
import BookingTransportModal from "../components/BookingTransportModal";
import SupplierContactModal from "../components/SupplierContactModal";
import BookingReadinessModal from "../components/BookingReadinessModal";
import BookingTravelersModal from "../components/BookingTravelersModal";
import HotelRoomingModal from "../components/HotelRoomingModal";
import TripIssuesModal from "../components/TripIssuesModal";
import { exportToCsv } from "../utils/csvExport";
import PermissionGuard from "../components/PermissionGuard";
import { usePermissions } from "../context/usePermissions";
import { notifySupplierConfirmationsChanged } from "../utils/supplierEvents";
import { notifyPaymentAttentionChanged } from "../utils/paymentEvents";
import { notifyHandoverChanged } from "../utils/handoverEvents";
import { getGuestPaymentMilestones } from "../utils/guestPaymentMilestones";

const initialFormState = {
    inquiry: "",
    customer: {
        fullName: "",
        email: "",
        whatsappNumber: "",
        country: "",
    },
    selectedPackage: "",
    travelStartDate: "",
    travelEndDate: "",
    numberOfTravelers: 1,
    vehicleType: "Car",
    totalPrice: 0,
    currency: "USD",
    advancePayment: 0,
    hotelAdvanceAmount: 0,
    hotelAdvanceDueDate: "",
    paymentDueDate: "",
    paymentStatus: "Pending",
    bookingStatus: "Pending",
    cancellationReason: "",
    specialRequests: "",
    adminNotes: "",
};

const Bookings = () => {
    const navigate = useNavigate();
    const { hasPermission } = usePermissions();
    const [searchParams] = useSearchParams();
    const initialKeyword = searchParams.get("keyword") || "";
    const openReadinessOnce = useRef(searchParams.get("open") === "readiness");

    const [bookings, setBookings] = useState([]);
    const [inquiries, setInquiries] = useState([]);
    const [packages, setPackages] = useState([]);

    const [formData, setFormData] = useState(initialFormState);
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [originalBookingStatus, setOriginalBookingStatus] = useState(null);
    const [cancellationDetails, setCancellationDetails] = useState(null);
    const [selectedPaymentBooking, setSelectedPaymentBooking] = useState(null);
    const [selectedPreparationBooking, setSelectedPreparationBooking] = useState(null);
    const [selectedHotelBooking, setSelectedHotelBooking] = useState(null);
    const [selectedHotelEmail, setSelectedHotelEmail] = useState(null);
    const [selectedSupplierContact, setSelectedSupplierContact] = useState(null);
    const [selectedItineraryBooking, setSelectedItineraryBooking] = useState(null);
    const [selectedTravelPackBooking, setSelectedTravelPackBooking] = useState(null);
    const [selectedActivityBooking, setSelectedActivityBooking] = useState(null);
    const [selectedTransportBooking, setSelectedTransportBooking] = useState(null);
    const [selectedReadinessBooking, setSelectedReadinessBooking] = useState(null);
    const [selectedTravelerBooking, setSelectedTravelerBooking] = useState(null);
    const [selectedRooming, setSelectedRooming] = useState(null);
    const [selectedTripIssuesBooking, setSelectedTripIssuesBooking] = useState(null);

    const [searchInput, setSearchInput] = useState(initialKeyword);
    const [keyword, setKeyword] = useState(initialKeyword);
    const [bookingStatus, setBookingStatus] = useState("");
    const [paymentStatus, setPaymentStatus] = useState("");
    const [vehicleType, setVehicleType] = useState("");

    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalBookings, setTotalBookings] = useState(0);

    const [loading, setLoading] = useState(false);
    const [formLoading, setFormLoading] = useState(false);
    const [pdfLoadingKey, setPdfLoadingKey] = useState("");
    const [exportLoading, setExportLoading] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const vehicleOptions = ["Car", "SUV", "Van", "Mini Bus", "Bus", "Private Vehicle", "Other"];

    const bookingStatusOptions = [
        "Pending",
        "Confirmed",
        "In Progress",
        "Completed",
        "Cancelled",
    ];

    const paymentStatusOptions = [
        "Pending",
        "Partially Paid",
        "Paid",
        "Refunded",
    ];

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

    const [beginPackagesRead, cancelPackagesRead] = useLatestRead();
    const fetchPackages = useCallback(async () => {
        const signal = beginPackagesRead();
        try {
            const response = await api.get("/packages", { signal,
                params: {
                    limit: 100,
                    status: "Active",
                },
            });
            if (signal.aborted) return;

            setPackages(response.data.packages || []);
        } catch (err) {
            if (signal.aborted) return;
            console.error("Failed to load packages", err);
        }
    }, [beginPackagesRead]);

    const [beginBookingsRead, cancelBookingsRead] = useLatestRead();
    const fetchBookings = useCallback(async () => {
        const signal = beginBookingsRead();
        try {
            setLoading(true);
            setError("");

            const params = {
                page,
                limit: 5,
            };

            if (keyword) {
                params.keyword = keyword;
            }

            if (bookingStatus) {
                params.bookingStatus = bookingStatus;
            }

            if (paymentStatus) {
                params.paymentStatus = paymentStatus;
            }

            if (vehicleType) {
                params.vehicleType = vehicleType;
            }

            const response = await api.get("/bookings", { signal, params });
            if (signal.aborted) return;

            const results = response.data.bookings || [];
            setBookings(results);
            if (openReadinessOnce.current && initialKeyword) {
                const match = results.find((booking) => booking.bookingCode === initialKeyword);
                if (match) {
                    openReadinessOnce.current = false;
                    setSelectedReadinessBooking(match);
                }
            }
            setTotalPages(response.data.totalPages || 1);
            setTotalBookings(response.data.totalBookings || 0);
        } catch (err) {
            if (signal.aborted) return;
            setError(err.response?.data?.message || "Failed to load bookings");
        } finally {
            if (!signal.aborted) {
                setLoading(false);
            }
        }
    }, [page, keyword, bookingStatus, paymentStatus, vehicleType, initialKeyword, beginBookingsRead]);

    useEffect(() => {
        const cancelInquiries = hasPermission("inquiry.view") ? deferRead(fetchInquiries, cancelInquiriesRead) : cancelInquiriesRead;
        const cancelPackages = deferRead(fetchPackages, cancelPackagesRead);
        return () => { cancelInquiries(); cancelPackages(); };
    }, [hasPermission, fetchInquiries, fetchPackages, cancelInquiriesRead, cancelPackagesRead]);

    useEffect(() => deferRead(fetchBookings, cancelBookingsRead), [fetchBookings, cancelBookingsRead]);


    const formatMoney = (amount, currency = "USD") => {
        const number = Number(amount);

        return `${currency} ${(Number.isFinite(number) ? number : 0).toLocaleString(
            "en-US",
            {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
            }
        )}`;
    };

    const handleCustomerChange = (e) => {
        const { name, value } = e.target;

        setFormData((prev) => ({
            ...prev,
            customer: {
                ...prev.customer,
                [name]: value,
            },
        }));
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

        if (!inquiryId) {
            setFormData((prev) => ({
                ...prev,
                inquiry: "",
            }));
            return;
        }

        const selectedInquiry = inquiries.find((item) => item._id === inquiryId);

        setFormData((prev) => ({
            ...prev,
            inquiry: inquiryId,
            customer: {
                fullName: selectedInquiry?.fullName || "",
                email: selectedInquiry?.email || "",
                whatsappNumber: selectedInquiry?.whatsappNumber || "",
                country: selectedInquiry?.country || "",
            },
            selectedPackage: selectedInquiry?.interestedPackage?._id || prev.selectedPackage,
            numberOfTravelers:
                selectedInquiry?.numberOfTravelers || prev.numberOfTravelers,
        }));
    };

    const resetForm = () => {
        setFormData(initialFormState);
        setEditingId(null);
        setOriginalBookingStatus(null);
        setCancellationDetails(null);
        setShowForm(false);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        try {
            setFormLoading(true);
            setError("");
            setSuccess("");

            const payload = {
                ...formData,
                inquiry: formData.inquiry || null,
                selectedPackage: formData.selectedPackage || null,
                numberOfTravelers: Number(formData.numberOfTravelers),
                totalPrice: Number(formData.totalPrice),
                advancePayment: Number(formData.advancePayment),
                hotelAdvanceAmount: Number(formData.hotelAdvanceAmount),
            };
            const enteringCancellation = formData.bookingStatus === "Cancelled" &&
                originalBookingStatus !== "Cancelled";
            if (!enteringCancellation) delete payload.cancellationReason;
            if (editingId) payload.expectedBookingStatus = originalBookingStatus;

            if (editingId) {
                await api.put(`/bookings/${editingId}`, payload);
                setSuccess("Booking updated successfully");
            } else {
                await api.post("/bookings", payload);
                setSuccess("Booking added successfully");
            }

            resetForm();
            notifySupplierConfirmationsChanged();
            notifyPaymentAttentionChanged();
            notifyHandoverChanged();
            fetchBookings();
            if (hasPermission("inquiry.view")) fetchInquiries();
        } catch (err) {
            setError(err.response?.data?.message || "Failed to save booking");
        } finally {
            setFormLoading(false);
        }
    };

    const handleEdit = (booking) => {
        setEditingId(booking._id);
        setOriginalBookingStatus(booking.bookingStatus);
        setCancellationDetails({ at: booking.cancelledAt, by: booking.cancelledByName });

        setFormData({
            inquiry: booking.inquiry?._id || "",
            customer: {
                fullName: booking.customer?.fullName || "",
                email: booking.customer?.email || "",
                whatsappNumber: booking.customer?.whatsappNumber || "",
                country: booking.customer?.country || "",
            },
            selectedPackage: booking.selectedPackage?._id || "",
            travelStartDate: toCalendarDateInput(booking.travelStartDate),
            travelEndDate: toCalendarDateInput(booking.travelEndDate),
            numberOfTravelers: booking.numberOfTravelers || 1,
            vehicleType: booking.vehicleType || "Car",
            totalPrice: booking.totalPrice || 0,
            currency: booking.currency || "USD",
            advancePayment: booking.advancePayment || 0,
            hotelAdvanceAmount: booking.hotelAdvanceAmount || 0,
            hotelAdvanceDueDate: toCalendarDateInput(booking.hotelAdvanceDueDate),
            paymentDueDate: toCalendarDateInput(booking.paymentDueDate),
            paymentStatus: booking.paymentStatus || "Pending",
            bookingStatus: booking.bookingStatus || "Pending",
            cancellationReason: booking.cancellationReason || "",
            specialRequests: booking.specialRequests || "",
            adminNotes: booking.adminNotes || "",
        });

        setShowForm(true);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const handleDelete = async (id) => {
        const confirmDelete = window.confirm(
            "Are you sure you want to delete this booking?"
        );

        if (!confirmDelete) {
            return;
        }

        try {
            setError("");
            setSuccess("");

            await api.delete(`/bookings/${id}`);

            setSuccess("Booking deleted successfully");
            notifySupplierConfirmationsChanged();
            notifyHandoverChanged();
            fetchBookings();
        } catch (err) {
            setError(err.response?.data?.message || "Failed to delete booking");
        }
    };

    const handleDownloadBookingPdf = async (booking, type) => {
        const loadingKey = `${type}-${booking._id}`;

        try {
            setPdfLoadingKey(loadingKey);
            setError("");
            setSuccess("");

            const endpoint = `/booking-pdf/${type}/${booking._id}`;

            const response = await api.post(
                endpoint,
                {},
                {
                    responseType: "blob",
                }
            );

            const blob = new Blob([response.data], {
                type: "application/pdf",
            });

            const fileUrl = window.URL.createObjectURL(blob);
            const link = document.createElement("a");

            const cleanBookingCode =
                booking.bookingCode
                    ?.toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/^-+|-+$/g, "") || "booking";

            link.href = fileUrl;
            link.download = `dream-ceylon-${type === "operations-brief" ? "operations" : type}-${cleanBookingCode}.pdf`;

            document.body.appendChild(link);
            link.click();
            link.remove();

            window.setTimeout(() => window.URL.revokeObjectURL(fileUrl), 1000);
        } catch (err) {
            let message = `Failed to download ${type === "operations-brief" ? "operations brief" : type} PDF.`;

            if (err.response?.data instanceof Blob) {
                const errorText = await err.response.data.text();

                try {
                    const errorJson = JSON.parse(errorText);
                    message = errorJson.error || errorJson.message || message;
                } catch {
                    message = errorText || message;
                }
            } else if (err.response?.data?.message) {
                message = err.response.data.message;
            }

            setError(message);
        } finally {
            setPdfLoadingKey("");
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
        setBookingStatus("");
        setPaymentStatus("");
        setVehicleType("");
        setPage(1);
    };

    const handleExportCsv = async () => {
        try {
            setExportLoading(true);
            setError("");

            const params = {
                page: 1,
                limit: 10000,
            };

            if (keyword) {
                params.keyword = keyword;
            }

            if (bookingStatus) {
                params.bookingStatus = bookingStatus;
            }

            if (paymentStatus) {
                params.paymentStatus = paymentStatus;
            }

            if (vehicleType) {
                params.vehicleType = vehicleType;
            }

            const response = await api.get("/bookings", { params });
            const exportBookings = response.data.bookings || [];

            const rows = exportBookings.map((booking) => ({
                "Booking Code": booking.bookingCode || "",
                "Customer Name": booking.customer?.fullName || "",
                Email: booking.customer?.email || "",
                WhatsApp: booking.customer?.whatsappNumber || "",
                Country: booking.customer?.country || "",
                Package: booking.selectedPackage?.title || "",
                "Start Date": formatCalendarDate(booking.travelStartDate),
                "End Date": formatCalendarDate(booking.travelEndDate),
                Travelers: booking.numberOfTravelers || 0,
                Vehicle: booking.vehicleType || "",
                "Total Price": booking.totalPrice || 0,
                "Advance Payment": booking.advancePayment || 0,
                "Hotel Advance Target": booking.hotelAdvanceAmount || 0,
                "Hotel Advance Due Date": booking.hotelAdvanceDueDate ? toCalendarDateInput(booking.hotelAdvanceDueDate) : "",
                "Payment Due Date": booking.paymentDueDate ? toCalendarDateInput(booking.paymentDueDate) : "",
                Balance:
                    Number(booking.totalPrice || 0) - Number(booking.advancePayment || 0),
                Currency: booking.currency || "",
                "Payment Status": booking.paymentStatus || "",
                "Booking Status": booking.bookingStatus || "",
                "Special Requests": booking.specialRequests || "",
                "Admin Notes": booking.adminNotes || "",
            }));

            const today = todayCalendarDate();
            exportToCsv(rows, `dream-ceylon-bookings-${today}.csv`);
        } catch (err) {
            setError(
                err.response?.data?.message ||
                err.response?.data?.error ||
                "Failed to export bookings CSV."
            );
        } finally {
            setExportLoading(false);
        }
    };

    return (
        <div>
            <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center mb-4 gap-3">
                <div>
                    <h2 className="fw-bold mb-1">Bookings</h2>
                    <p className="text-muted mb-0">
                        Manage confirmed customers, travel dates, payments, and booking
                        status.
                    </p>
                </div>

                <div className="d-flex gap-2">
                    <PermissionGuard permission="report.export">
                        <button
                            className="btn btn-success"
                            onClick={handleExportCsv}
                            disabled={exportLoading}
                        >
                            <FaFileCsv className="me-2" />
                            {exportLoading ? "Exporting..." : "Export CSV"}
                        </button>
                    </PermissionGuard>

                    <PermissionGuard permission="booking.create">
                        <button
                            className="btn btn-primary"
                            onClick={() => {
                                setShowForm((prev) => !prev);
                                setEditingId(null);
                                setOriginalBookingStatus(null);
                                setCancellationDetails(null);
                                setFormData(initialFormState);
                            }}
                        >
                            <FaPlus className="me-2" />
                            Add Booking
                        </button>
                    </PermissionGuard>
                </div>
            </div>

            {error && <div className="alert alert-danger">{error}</div>}
            {success && <div className="alert alert-success">{success}</div>}

            {showForm && (
                <div className="card border-0 shadow-sm rounded-4 mb-4">
                    <div className="card-body">
                        <h5 className="fw-bold mb-3">
                            {editingId ? "Edit Booking" : "Add New Booking"}
                        </h5>

                        <form onSubmit={handleSubmit}>
                            <div className="row g-3">
                                <div className="col-12">
                                    <label className="form-label fw-semibold">
                                        Link Existing Inquiry
                                    </label>
                                    <select
                                        name="inquiry"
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
                                    <small className="text-muted">
                                        Selecting an inquiry will auto-fill customer details.
                                    </small>
                                </div>

                                <div className="col-12">
                                    <h6 className="fw-bold mt-2 mb-0">Customer Details</h6>
                                </div>

                                <div className="col-12 col-md-6">
                                    <label className="form-label fw-semibold">Full Name</label>
                                    <input
                                        type="text"
                                        name="fullName"
                                        className="form-control"
                                        value={formData.customer.fullName}
                                        onChange={handleCustomerChange}
                                        required
                                    />
                                </div>

                                <div className="col-12 col-md-6">
                                    <label className="form-label fw-semibold">Email</label>
                                    <input
                                        type="email"
                                        name="email"
                                        className="form-control"
                                        value={formData.customer.email}
                                        onChange={handleCustomerChange}
                                        required
                                    />
                                </div>

                                <div className="col-12 col-md-6">
                                    <label className="form-label fw-semibold">
                                        WhatsApp Number
                                    </label>
                                    <input
                                        type="text"
                                        name="whatsappNumber"
                                        className="form-control"
                                        value={formData.customer.whatsappNumber}
                                        onChange={handleCustomerChange}
                                        required
                                    />
                                </div>

                                <div className="col-12 col-md-6">
                                    <label className="form-label fw-semibold">Country</label>
                                    <input
                                        type="text"
                                        name="country"
                                        className="form-control"
                                        value={formData.customer.country}
                                        onChange={handleCustomerChange}
                                        required
                                    />
                                </div>

                                <div className="col-12">
                                    <h6 className="fw-bold mt-2 mb-0">Tour Details</h6>
                                </div>

                                <div className="col-12 col-md-6">
                                    <label className="form-label fw-semibold">Tour Package</label>
                                    <select
                                        name="selectedPackage"
                                        className="form-select"
                                        value={formData.selectedPackage}
                                        onChange={handleChange}
                                    >
                                        <option value="">No package selected</option>
                                        {packages.map((tourPackage) => (
                                            <option key={tourPackage._id} value={tourPackage._id}>
                                                {tourPackage.title} - {tourPackage.durationDays} days
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="col-12 col-md-3">
                                    <label className="form-label fw-semibold">Start Date</label>
                                    <input
                                        type="date"
                                        name="travelStartDate"
                                        className="form-control"
                                        value={formData.travelStartDate}
                                        onChange={handleChange}
                                        required
                                    />
                                </div>

                                <div className="col-12 col-md-3">
                                    <label className="form-label fw-semibold">End Date</label>
                                    <input
                                        type="date"
                                        name="travelEndDate"
                                        className="form-control"
                                        value={formData.travelEndDate}
                                        onChange={handleChange}
                                        required
                                    />
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">Travelers</label>
                                    <input
                                        type="number"
                                        name="numberOfTravelers"
                                        className="form-control"
                                        value={formData.numberOfTravelers}
                                        onChange={handleChange}
                                        min="1"
                                        required
                                    />
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">Vehicle Type</label>
                                    <select
                                        name="vehicleType"
                                        className="form-select"
                                        value={formData.vehicleType}
                                        onChange={handleChange}
                                    >
                                        {vehicleOptions.map((item) => (
                                            <option key={item} value={item}>
                                                {item}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">Currency</label>
                                    <select
                                        name="currency"
                                        className="form-select"
                                        value={formData.currency}
                                        onChange={handleChange}
                                    >
                                        <option value="USD">USD</option>
                                        <option value="LKR">LKR</option>
                                        <option value="EUR">EUR</option>
                                        <option value="GBP">GBP</option>
                                    </select>
                                    {editingId && <small className="text-muted">Currency is locked once a payment record or paid amount exists.</small>}
                                </div>

                                <div className="col-12">
                                    <h6 className="fw-bold mt-2 mb-0">Payment Details</h6>
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">Total Price</label>
                                    <input
                                        type="number"
                                        name="totalPrice"
                                        className="form-control"
                                        value={formData.totalPrice}
                                        onChange={handleChange}
                                        min="0"
                                        required
                                    />
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">
                                        Advance Payment
                                    </label>
                                    <input
                                        type="number"
                                        name="advancePayment"
                                        className="form-control"
                                        value={formData.advancePayment}
                                        onChange={handleChange}
                                        min="0"
                                    />
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">
                                        Payment Status
                                    </label>
                                    <select
                                        name="paymentStatus"
                                        className="form-select"
                                        value={formData.paymentStatus}
                                        onChange={handleChange}
                                    >
                                        {paymentStatusOptions.map((item) => (
                                            <option key={item} value={item}>
                                                {item}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">Hotel advance to collect</label>
                                    <input type="number" name="hotelAdvanceAmount" className="form-control"
                                        value={formData.hotelAdvanceAmount} onChange={handleChange} min="0" step="0.01"
                                        max={formData.totalPrice} />
                                    <small className="text-muted">Enter the guest amount in the booking currency, such as 50% of hotel charges. This is a target, not a received payment.</small>
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">Hotel advance due date</label>
                                    <input type="date" name="hotelAdvanceDueDate" className="form-control"
                                        value={formData.hotelAdvanceDueDate} onChange={handleChange}
                                        max={formData.paymentDueDate || undefined} />
                                    <small className="text-muted">Required when the hotel advance is greater than zero.</small>
                                </div>

                                <div className="col-12 col-md-4">
                                    <label className="form-label fw-semibold">Final balance due date</label>
                                    <input
                                        type="date"
                                        name="paymentDueDate"
                                        className="form-control"
                                        value={formData.paymentDueDate}
                                        onChange={handleChange}
                                        min={formData.hotelAdvanceDueDate || undefined}
                                    />
                                    <small className="text-muted">Optional agreed date for collecting the remaining balance.</small>
                                </div>

                                <div className="col-12 col-md-6">
                                    <label className="form-label fw-semibold">
                                        Booking Status
                                    </label>
                                    <select
                                        name="bookingStatus"
                                        className="form-select"
                                        value={formData.bookingStatus}
                                        onChange={handleChange}
                                    >
                                        {bookingStatusOptions.map((item) => (
                                            <option key={item} value={item}>
                                                {item}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="col-12 col-md-6">
                                    <label className="form-label fw-semibold">
                                        Balance Amount
                                    </label>
                                    <input
                                        type="text"
                                        className="form-control"
                                        value={formatMoney(
                                            Number(formData.totalPrice || 0) -
                                            Number(formData.advancePayment || 0),
                                            formData.currency
                                        )}
                                        disabled
                                    />
                                </div>

                                {formData.bookingStatus === "Cancelled" && originalBookingStatus !== "Cancelled" &&
                                    <div className="col-12">
                                        <label className="form-label fw-semibold" htmlFor="booking-cancellation-reason">Cancellation reason *</label>
                                        <textarea id="booking-cancellation-reason" name="cancellationReason" className="form-control" rows="2"
                                            value={formData.cancellationReason} onChange={handleChange}
                                            minLength={10} maxLength={300} required
                                            placeholder="Record why the trip was cancelled" />
                                        <small className="text-muted">This reason appears in booking history. Review hotel, transport and finance separately after saving.</small>
                                    </div>}
                                {formData.bookingStatus === "Cancelled" && originalBookingStatus === "Cancelled" &&
                                    <div className="col-12"><div className="alert alert-secondary mb-0 small">
                                        <strong>Cancellation:</strong> {formData.cancellationReason || "No reason recorded for this older booking."}
                                        {cancellationDetails?.at && <div>Recorded {new Date(cancellationDetails.at).toLocaleString("en-GB", {
                                            timeZone: "Asia/Colombo", dateStyle: "medium", timeStyle: "short",
                                        })} (Sri Lanka) {cancellationDetails.by && `by ${cancellationDetails.by}`}</div>}
                                    </div></div>}
                                {originalBookingStatus === "Cancelled" && formData.bookingStatus !== "Cancelled" &&
                                    <div className="col-12"><div className="alert alert-info mb-0 small">
                                        Reopening clears the current cancellation details; the earlier reason remains in booking history.
                                    </div></div>}

                                <div className="col-12">
                                    <label className="form-label fw-semibold">
                                        Special Requests
                                    </label>
                                    <textarea
                                        name="specialRequests"
                                        className="form-control"
                                        rows="3"
                                        value={formData.specialRequests}
                                        onChange={handleChange}
                                        placeholder="Customer special requests..."
                                    ></textarea>
                                </div>

                                <div className="col-12">
                                    <label className="form-label fw-semibold">Admin Notes</label>
                                    <textarea
                                        name="adminNotes"
                                        className="form-control"
                                        rows="3"
                                        value={formData.adminNotes}
                                        onChange={handleChange}
                                        placeholder="Internal booking notes..."
                                    ></textarea>
                                </div>
                            </div>

                            <div className="d-flex gap-2 mt-4">
                                <PermissionGuard permission={editingId ? "booking.update" : "booking.create"}>
                                    <button
                                        type="submit"
                                        className="btn btn-primary"
                                        disabled={formLoading}
                                    >
                                        {formLoading
                                            ? "Saving..."
                                            : editingId
                                                ? "Update Booking"
                                                : "Save Booking"}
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
                        <div className="col-12 col-lg-5">
                            <form onSubmit={handleSearch}>
                                <div className="input-group">
                                    <input
                                        type="text"
                                        className="form-control"
                                        placeholder="Search booking code, name, email, country..."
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
                            <select
                                className="form-select"
                                value={bookingStatus}
                                onChange={(e) => {
                                    setPage(1);
                                    setBookingStatus(e.target.value);
                                }}
                            >
                                <option value="">All Booking</option>
                                {bookingStatusOptions.map((item) => (
                                    <option key={item} value={item}>
                                        {item}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="col-12 col-md-4 col-lg-2">
                            <select
                                className="form-select"
                                value={paymentStatus}
                                onChange={(e) => {
                                    setPage(1);
                                    setPaymentStatus(e.target.value);
                                }}
                            >
                                <option value="">All Payment</option>
                                {paymentStatusOptions.map((item) => (
                                    <option key={item} value={item}>
                                        {item}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="col-12 col-md-4 col-lg-2">
                            <select
                                className="form-select"
                                value={vehicleType}
                                onChange={(e) => {
                                    setPage(1);
                                    setVehicleType(e.target.value);
                                }}
                            >
                                <option value="">All Vehicles</option>
                                {vehicleOptions.map((item) => (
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
                        <h5 className="fw-bold mb-0">Booking List</h5>
                        <small className="text-muted">Total: {totalBookings} bookings</small>
                    </div>

                    {loading ? (
                        <p className="text-muted">Loading bookings...</p>
                    ) : bookings.length === 0 ? (
                        <p className="text-muted mb-0">No bookings found.</p>
                    ) : (
                        <div className="table-responsive">
                            <table className="table align-middle">
                                <thead>
                                <tr>
                                    <th>Booking</th>
                                    <th>Customer</th>
                                    <th>Travel Dates</th>
                                    <th>Vehicle</th>
                                    <th>Total</th>
                                    <th>Payment</th>
                                    <th>Status</th>
                                    <th className="text-end">Actions</th>
                                </tr>
                                </thead>

                                <tbody>
                                {bookings.map((booking) => (
                                    <tr key={booking._id}>
                                        <td>
                                            <div>
                                                <h6 className="mb-1">{booking.bookingCode}</h6>
                                                <small className="text-muted">
                                                    {booking.selectedPackage?.title || "No package"}
                                                </small>
                                                <small className="d-block text-muted">
                                                    Preparation: {(booking.preparationTasks || []).filter((task) => task.completedAt).length}/{booking.preparationTasks?.length || 0}
                                                </small>
                                                <button
                                                    type="button"
                                                    className="btn btn-link btn-sm p-0 text-start d-block"
                                                    onClick={() => setSelectedTravelerBooking(booking)}
                                                    aria-label={`Traveler roster for ${booking.bookingCode}`}
                                                >
                                                    <FaUsers className="me-1" />{booking.travelerNames?.length || 0}/{booking.numberOfTravelers} travelers named
                                                </button>
                                                {!["Completed", "Cancelled"].includes(booking.bookingStatus) && <button
                                                    type="button"
                                                    className="btn btn-link btn-sm p-0 text-start d-block mb-1"
                                                    onClick={() => setSelectedReadinessBooking(booking)}
                                                    aria-label={`Readiness review for ${booking.bookingCode}`}
                                                >
                                                    <FaClipboardCheck className="me-1" />Readiness review
                                                </button>}
                                                <button
                                                    type="button"
                                                    className="btn btn-link btn-sm p-0 text-start d-block"
                                                    onClick={() => setSelectedHotelBooking(booking)}
                                                    aria-label={`View hotel reservations for ${booking.bookingCode}`}
                                                >
                                                    <FaHotel className="me-1" />
                                                    {(booking.hotelStays || []).filter((stay) => stay.status === "Confirmed").length} confirmed / {(booking.hotelStays || []).filter((stay) => stay.status !== "Cancelled").length} active stays
                                                </button>
                                                <button type="button" className="btn btn-link btn-sm p-0 text-start d-block mt-1"
                                                    onClick={() => navigate(`/excursions?booking=${booking._id}`)}
                                                    aria-label={`Activities and excursions for ${booking.bookingCode}`}>
                                                    <FaClipboardCheck className="me-1" />Activities &amp; Excursions
                                                </button>
                                                <PermissionGuard permission="pdf.generate">
                                                    <button type="button" className="btn btn-link btn-sm p-0 text-start d-block mt-1"
                                                        onClick={() => setSelectedTravelPackBooking(booking)}
                                                        aria-label={`Guest travel pack for ${booking.bookingCode}`}><FaPrint className="me-1" />Guest travel pack</button>
                                                </PermissionGuard>
                                            </div>
                                        </td>

                                        <td>
                                            <div>
                                                <h6 className="mb-1">
                                                    {booking.customer?.fullName}
                                                </h6>
                                                <small className="text-muted">
                                                    {booking.customer?.country}
                                                    <br />
                                                    {booking.customer?.whatsappNumber}
                                                </small>
                                            </div>
                                        </td>

                                        <td>
                                            <small>
                                                {formatCalendarDate(booking.travelStartDate)} -{" "}
                                                {formatCalendarDate(booking.travelEndDate)}
                                            </small>
                                        </td>

                                        <td>
                                            <div>{booking.vehicleType}</div>
                                            <button
                                                type="button"
                                                className="btn btn-link btn-sm p-0 text-start"
                                                onClick={() => setSelectedTransportBooking(booking)}
                                                aria-label={`Transport arrangements for ${booking.bookingCode}`}
                                            >
                                                <FaCar className="me-1" />
                                                {(booking.transportAssignments || []).filter((item) => item.status === "Confirmed").length} confirmed / {(booking.transportAssignments || []).filter((item) => item.status !== "Cancelled").length} active
                                            </button>
                                        </td>

                                        <td>
                                            {formatMoney(booking.totalPrice, booking.currency)}
                                            <br />
                                            <small className="text-muted">
                                                Advance:{" "}
                                                {formatMoney(
                                                    booking.advancePayment,
                                                    booking.currency
                                                )}
                                            </small>
                                        </td>

                                        <td>
                                            <PaymentBadge status={booking.paymentStatus} />
                                            {getGuestPaymentMilestones(booking).filter((stage) => stage.outstanding > 0).map((stage) => (
                                                <small key={stage.label} className="d-block text-muted mt-1">
                                                    {stage.label}: {formatMoney(stage.outstanding, booking.currency)} · {formatCalendarDate(stage.dueDate)}
                                                </small>
                                            ))}
                                        </td>

                                        <td>
                                            <BookingBadge status={booking.bookingStatus} />
                                        </td>

                                        <td className="text-end">
                                            <div className="d-flex justify-content-end gap-2">
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-outline-primary"
                                                    onClick={() => setSelectedItineraryBooking(booking)}
                                                    title={`${booking.itineraryDays?.length || 0} itinerary entries`}
                                                    aria-label={`Itinerary for ${booking.bookingCode}`}
                                                >
                                                    <FaMapMarkedAlt /> {booking.itineraryDays?.length || 0}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-outline-primary"
                                                    onClick={() => setSelectedPreparationBooking(booking)}
                                                    title="Booking preparation checklist"
                                                    aria-label={`Preparation checklist for ${booking.bookingCode}`}
                                                >
                                                    <FaClipboardCheck />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-outline-secondary"
                                                    onClick={() => setSelectedActivityBooking(booking)}
                                                    title="Booking history and handover notes"
                                                    aria-label={`History and handover notes for ${booking.bookingCode}`}
                                                >
                                                    <FaHistory />
                                                </button>
                                                <button type="button" className="btn btn-sm btn-outline-primary"
                                                    onClick={() => setSelectedTripIssuesBooking(booking)}
                                                    title="Trip support and issue history" aria-label={`Trip issues for ${booking.bookingCode}`}>
                                                    <FaLifeRing />
                                                </button>
                                                <PermissionGuard all={["cost.view", "quotation.view", "booking.view"]}>
                                                    <button
                                                        className="btn btn-sm btn-outline-secondary"
                                                        onClick={() => navigate(`/cost-profit?type=booking&id=${booking._id}`)}
                                                        title="Supplier costs, payment vouchers and booked profit"
                                                        aria-label={`Supplier costs and payment vouchers for ${booking.bookingCode}`}
                                                    >
                                                        <FaCoins />
                                                    </button>
                                                </PermissionGuard>
                                                <PermissionGuard permission="followUp.manage">
                                                    <button
                                                        className="btn btn-sm btn-outline-warning"
                                                        onClick={() =>
                                                            navigate(`/follow-ups?booking=${booking._id}`)
                                                        }
                                                        title="Create follow-up"
                                                    >
                                                        <FaBell />
                                                    </button>
                                                </PermissionGuard>

                                                <PermissionGuard permission="payment.view">
                                                    <button
                                                        className="btn btn-sm btn-outline-warning"
                                                        onClick={() => setSelectedPaymentBooking(booking)}
                                                        title="Payment history, individual receipts and guest statement"
                                                    >
                                                        <FaWallet />
                                                    </button>
                                                </PermissionGuard>

                                                <PermissionGuard permission="pdf.generate">
                                                    <button
                                                        className="btn btn-sm btn-outline-success"
                                                        onClick={() =>
                                                            handleDownloadBookingPdf(booking, "invoice")
                                                        }
                                                        disabled={
                                                            pdfLoadingKey === `invoice-${booking._id}`
                                                        }
                                                        title="Download invoice PDF"
                                                    >
                                                        <FaFileInvoiceDollar />
                                                    </button>
                                                </PermissionGuard>

                                                <PermissionGuard permission="pdf.generate">
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-info"
                                                        onClick={() => handleDownloadBookingPdf(booking, "operations-brief")}
                                                        disabled={pdfLoadingKey === `operations-brief-${booking._id}` || booking.bookingStatus === "Cancelled"}
                                                        title="Download internal trip operations brief"
                                                        aria-label={`Download operations brief for ${booking.bookingCode}`}
                                                    >
                                                        <FaPrint />
                                                    </button>
                                                </PermissionGuard>

                                                <PermissionGuard permission="booking.update">
                                                    <button
                                                        className="btn btn-sm btn-outline-primary"
                                                        onClick={() => handleEdit(booking)}
                                                        title="Edit booking"
                                                    >
                                                        <FaEdit />
                                                    </button>
                                                </PermissionGuard>

                                                <PermissionGuard permission="booking.delete">
                                                    <button
                                                        className="btn btn-sm btn-outline-danger"
                                                        onClick={() => handleDelete(booking._id)}
                                                        title="Delete booking"
                                                    >
                                                        <FaTrash />
                                                    </button>
                                                </PermissionGuard>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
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

            <PermissionGuard permission="payment.view">
                {selectedPaymentBooking && (
                    <BookingPaymentsModal
                        booking={selectedPaymentBooking}
                        onClose={() => setSelectedPaymentBooking(null)}
                        onPaymentChanged={fetchBookings}
                    />
                )}
            </PermissionGuard>
            {selectedReadinessBooking && (
                <BookingReadinessModal
                    key={selectedReadinessBooking._id}
                    bookingId={selectedReadinessBooking._id}
                    onClose={() => setSelectedReadinessBooking(null)}
                    onOpenSection={(section, booking) => {
                        setSelectedReadinessBooking(null);
                        if (section === "booking") handleEdit(booking);
                        if (section === "travelers") setSelectedTravelerBooking(booking);
                        if (section === "itinerary") setSelectedItineraryBooking(booking);
                        if (section === "hotels") setSelectedHotelBooking(booking);
                        if (section === "transport") setSelectedTransportBooking(booking);
                        if (section === "activities") navigate(`/excursions?booking=${booking._id}`);
                        if (section === "tasks") setSelectedPreparationBooking(booking);
                    }}
                />
            )}
            {selectedTravelerBooking && <BookingTravelersModal
                key={selectedTravelerBooking._id}
                bookingId={selectedTravelerBooking._id}
                onClose={() => setSelectedTravelerBooking(null)}
                onChanged={fetchBookings}
            />}
            {selectedPreparationBooking && (
                <BookingPreparationModal
                    booking={selectedPreparationBooking}
                    onClose={() => setSelectedPreparationBooking(null)}
                    onChanged={fetchBookings}
                />
            )}
            {selectedHotelBooking && (
                <BookingHotelsModal
                    booking={selectedHotelBooking}
                    onClose={() => setSelectedHotelBooking(null)}
                    onChanged={fetchBookings}
                    onPrepareEmail={(stayId) => {
                        setSelectedHotelEmail({ bookingId: selectedHotelBooking._id, stayId, purpose: "confirmation" });
                        setSelectedHotelBooking(null);
                    }}
                    onPrepareCancellation={(stayId) => {
                        setSelectedHotelEmail({ bookingId: selectedHotelBooking._id, stayId, purpose: "cancellation" });
                        setSelectedHotelBooking(null);
                    }}
                    onPrepareRooming={(stayId) => {
                        setSelectedRooming({ bookingId: selectedHotelBooking._id, stayId });
                        setSelectedHotelBooking(null);
                    }}
                    onOpenContacts={(itemId) => {
                        setSelectedSupplierContact({ bookingId: selectedHotelBooking._id, type: "hotel", itemId });
                        setSelectedHotelBooking(null);
                    }}
                />
            )}
            {selectedHotelEmail && <HotelSupplierEmailModal
                key={`${selectedHotelEmail.bookingId}-${selectedHotelEmail.stayId}-${selectedHotelEmail.purpose}`}
                bookingId={selectedHotelEmail.bookingId}
                stayId={selectedHotelEmail.stayId}
                purpose={selectedHotelEmail.purpose}
                onClose={() => setSelectedHotelEmail(null)}
            />}
            {selectedRooming && <HotelRoomingModal
                key={`${selectedRooming.bookingId}-${selectedRooming.stayId}`}
                {...selectedRooming}
                onClose={() => setSelectedRooming(null)}
                onOpenRoster={() => {
                    setSelectedTravelerBooking({ _id: selectedRooming.bookingId });
                    setSelectedRooming(null);
                }}
            />}
            {selectedSupplierContact && <SupplierContactModal
                key={`${selectedSupplierContact.bookingId}-${selectedSupplierContact.itemId}`}
                {...selectedSupplierContact}
                onClose={() => { setSelectedSupplierContact(null); fetchBookings(); }}
                onChanged={fetchBookings}
            />}
            {selectedTravelPackBooking && <GuestTravelPackModal key={selectedTravelPackBooking._id} booking={selectedTravelPackBooking}
                onClose={() => setSelectedTravelPackBooking(null)}
                onOpenItinerary={() => { setSelectedItineraryBooking(selectedTravelPackBooking); setSelectedTravelPackBooking(null); }}
                onOpenHotels={() => { setSelectedHotelBooking(selectedTravelPackBooking); setSelectedTravelPackBooking(null); }}
                onOpenTransport={() => { setSelectedTransportBooking(selectedTravelPackBooking); setSelectedTravelPackBooking(null); }}
                onOpenActivities={() => navigate(`/excursions?booking=${selectedTravelPackBooking._id}`)} />}
            {selectedItineraryBooking && (
                <BookingItineraryModal
                    booking={selectedItineraryBooking}
                    onClose={() => setSelectedItineraryBooking(null)}
                    onChanged={fetchBookings}
                    onDownloadGuestPdf={() => handleDownloadBookingPdf(selectedItineraryBooking, "guest-itinerary")}
                    downloadingGuestPdf={pdfLoadingKey === `guest-itinerary-${selectedItineraryBooking._id}`}
                />
            )}
            {selectedActivityBooking && (
                <BookingActivityModal
                    key={selectedActivityBooking._id}
                    booking={selectedActivityBooking}
                    onClose={() => setSelectedActivityBooking(null)}
                />
            )}
            {selectedTripIssuesBooking && <TripIssuesModal
                key={selectedTripIssuesBooking._id}
                bookingId={selectedTripIssuesBooking._id}
                onClose={() => setSelectedTripIssuesBooking(null)}
            />}
            {selectedTransportBooking && (
                <BookingTransportModal
                    key={selectedTransportBooking._id}
                    booking={selectedTransportBooking}
                    onClose={() => setSelectedTransportBooking(null)}
                    onChanged={fetchBookings}
                    onOpenContacts={(itemId) => {
                        setSelectedSupplierContact({ bookingId: selectedTransportBooking._id, type: "transport", itemId });
                        setSelectedTransportBooking(null);
                    }}
                />
            )}
        </div>
    );
};

const BookingBadge = ({ status }) => {
    const className =
        status === "Confirmed"
            ? "text-bg-success"
            : status === "In Progress"
                ? "text-bg-info"
                : status === "Completed"
                    ? "text-bg-primary"
                    : status === "Cancelled"
                        ? "text-bg-danger"
                        : "text-bg-warning";

    return <span className={`badge ${className}`}>{status}</span>;
};

const PaymentBadge = ({ status }) => {
    const className =
        status === "Paid"
            ? "text-bg-success"
            : status === "Partially Paid"
                ? "text-bg-warning"
                : status === "Refunded"
                    ? "text-bg-info"
                    : "text-bg-secondary";

    return <span className={`badge ${className}`}>{status}</span>;
};

export default Bookings;
