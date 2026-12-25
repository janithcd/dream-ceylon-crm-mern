import axios from "axios";
import { readSavedAdmin } from "../utils/savedAdmin";
import { isCrmApiRequest } from "../utils/apiRequestPath";

const api = axios.create({
    baseURL:
        import.meta.env.VITE_API_BASE_URL ||
        import.meta.env.VITE_API_URL ||
        "http://localhost:5000/api",
    allowAbsoluteUrls: false,
    headers: {
        "Content-Type": "application/json",
    },
});

api.interceptors.request.use(
    (config) => {
        // Only this application's relative API paths may carry its login token.
        if (!isCrmApiRequest(config.url, config.baseURL, api.defaults.baseURL)) {
            return Promise.reject(new Error("Invalid CRM API request URL."));
        }
        const admin = readSavedAdmin();
        if (admin?.token) config.headers.Authorization = `Bearer ${admin.token}`;

        return config;
    },
    (error) => Promise.reject(error)
);

export default api;