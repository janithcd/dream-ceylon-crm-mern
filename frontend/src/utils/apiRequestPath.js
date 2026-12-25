// Axios combines these paths with the configured CRM API base URL. Do not allow
// absolute URLs, protocol-relative URLs, whitespace/control characters or overrides.
export const isCrmApiRequest = (url, baseURL, expectedBaseURL) =>
    typeof url === "string" && /^\/(?![\/\\])/.test(url) &&
    !/[\\\s\x00-\x1f\x7f]/.test(url) && baseURL === expectedBaseURL;
