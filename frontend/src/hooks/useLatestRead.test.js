import test from "node:test";
import assert from "node:assert/strict";
import { deferRead } from "./useLatestRead.js";

test("deferred read starts after synchronous effect setup", async () => {
    let started = 0;
    let canceled = 0;
    const cleanup = deferRead(() => { started += 1; }, () => { canceled += 1; });
    assert.equal(started, 0);
    await Promise.resolve();
    assert.equal(started, 1);
    cleanup();
    assert.equal(canceled, 1);
});

test("Strict Mode cleanup discards a queued obsolete read", async () => {
    let started = 0;
    let canceled = 0;
    const cleanup = deferRead(() => { started += 1; }, () => { canceled += 1; });
    cleanup();
    const latestCleanup = deferRead(() => { started += 1; }, () => { canceled += 1; });
    await Promise.resolve();
    assert.equal(started, 1);
    assert.equal(canceled, 1);
    latestCleanup();
    assert.equal(canceled, 2);
});
