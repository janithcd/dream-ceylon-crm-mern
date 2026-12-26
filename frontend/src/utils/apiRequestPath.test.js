import { test } from "node:test";
import assert from "node:assert/strict";
import { isCrmApiRequest } from "./apiRequestPath.js";

test("CRM authorization is limited to slash-relative paths and the configured base URL", () => {
    for (const path of ["/bookings", "/finance/costs/123?filter=due", "/inquiries?keyword=Jane%20Doe"]) {
        assert.equal(isCrmApiRequest(path, "/api", "/api"), true);
    }
    for (const path of ["https://other.example/", "//other.example/", "/\\other.example/", "/\n/other.example/", null, "bookings"]) {
        assert.equal(isCrmApiRequest(path, "/api", "/api"), false);
    }
    assert.equal(isCrmApiRequest("/bookings", "https://other.example", "/api"), false);
});
