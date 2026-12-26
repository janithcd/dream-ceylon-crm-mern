// Catalog searches are literal text, never MongoDB regular expressions or operators.
const badRequest = (message) => Object.assign(new Error(message), { status: 400 });

const readCatalogQuery = (query, defaultLimit = 10) => {
    for (const [key, value] of Object.entries(query)) {
        if (typeof value !== "string" || key.includes("$") || key.includes("[") || key.includes(".")) {
            throw badRequest("Invalid catalog filter.");
        }
    }
    const keyword = (query.keyword || "").trim();
    if (keyword.length > 120) throw badRequest("Search text must be at most 120 characters.");
    const positiveInteger = (value, fallback, max) => {
        if (value === undefined || value === "") return fallback;
        if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < 1) {
            throw badRequest("Page and limit must be positive whole numbers.");
        }
        return Math.min(Number(value), max);
    };
    return {
        ...query,
        keyword: keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        page: positiveInteger(query.page, 1, 10000),
        limit: positiveInteger(query.limit, defaultLimit, 100),
    };
};

// Only explicitly supported fields may be updated; never forward client update operators.
const pickCatalogUpdate = (body, fields) => {
    if (!body || typeof body !== "object" || Array.isArray(body)) throw badRequest("Invalid update body.");
    if (Object.keys(body).some(key => key.startsWith("$") || key.includes(".") || ["__proto__", "constructor", "prototype"].includes(key))) {
        throw badRequest("Invalid update field.");
    }
    const result = Object.fromEntries(fields.filter(key => Object.hasOwn(body, key)).map(key => [key, body[key]]));
    if (!Object.keys(result).length) throw badRequest("No supported update fields were provided.");
    return result;
};

const sendCatalogError = (res, error, message = "Server error") => {
    if (error.status === 400 || error.name === "ValidationError" || error.name === "CastError") {
        return res.status(400).json({ message: error.status === 400 ? error.message : "Invalid catalog data." });
    }
    console.error("Catalog request failed:", error.name);
    return res.status(500).json({ message });
};

module.exports = { readCatalogQuery, pickCatalogUpdate, sendCatalogError };
