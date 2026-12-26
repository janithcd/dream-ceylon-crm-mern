const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readCatalogQuery, pickCatalogUpdate, sendCatalogError } = require("../utils/catalogRequest");

test("catalog search escapes metacharacters and caps pagination", () => {
    const query = readCatalogQuery({ keyword: " (a+)+$ [x] ", page: "2", limit: "999" });
    assert.equal(query.keyword, "\\(a\\+\\)\\+\\$ \\[x\\]");
    assert.equal(query.page, 2);
    assert.equal(query.limit, 100);
    assert.equal(readCatalogQuery({}, 12).limit, 12);
});
test("catalog rejects repeated, nested and excessive filters", () => {
    for (const query of [{ keyword: ["a", "b"] }, { category: { $ne: "" } }, { "category[$ne]": "" },
        { keyword: "x".repeat(121) }, { page: "Infinity" }, { limit: "0" }, { limit: "1.5" }]) {
        assert.throws(() => readCatalogQuery(query), { status: 400 });
    }
});
test("catalog updates are allowlisted and reject database operators", () => {
    assert.deepEqual(pickCatalogUpdate({ name: "New name", createdAt: "ignored", _id: "ignored" }, ["name"]), { name: "New name" });
    for (const body of [{ $unset: { name: 1 } }, { "name.value": 1 }, { constructor: {} }, [], null, { createdAt: "ignored" }]) {
        assert.throws(() => pickCatalogUpdate(body, ["name"]), { status: 400 });
    }
});
test("unexpected catalog errors do not disclose database details", t => {
    t.mock.method(console, "error", () => {});
    const res = { status(code) { this.code = code; return this; }, json(value) { this.value = value; } };
    sendCatalogError(res, Error("private database details"));
    assert.equal(res.code, 500);
    assert.deepEqual(res.value, { message: "Server error" });
});
