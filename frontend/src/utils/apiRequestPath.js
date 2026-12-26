// Only slash-relative CRM paths may carry the login token. Reject absolute URLs,
// alternate base URLs, whitespace, backslashes and ASCII control characters.
export const isCrmApiRequest = (url, baseURL, expectedBaseURL) =>
    typeof url === "string" && url.startsWith("/") && !url.startsWith("//") &&
    !url.includes("\\") && !/\s/.test(url) &&
    ![...url].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) &&
    baseURL === expectedBaseURL;
