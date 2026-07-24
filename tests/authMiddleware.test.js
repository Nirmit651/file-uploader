import test from "node:test";
import assert from "node:assert/strict";
import { requireAuthentication } from "../middleware/authMiddleware.js";

test("authenticated requests continue to the next handler", () => {
    let nextCalled = false;
    const req = { isAuthenticated: () => true };
    const res = { redirect: () => assert.fail("redirect should not be called") };

    requireAuthentication(req, res, () => {
        nextCalled = true;
    });

    assert.equal(nextCalled, true);
});

test("unauthenticated requests redirect to login", () => {
    let redirectedTo = "";
    const req = { isAuthenticated: () => false };
    const res = {
        redirect: (path) => {
            redirectedTo = path;
        },
    };

    requireAuthentication(req, res, () => assert.fail("next should not be called"));

    assert.equal(redirectedTo, "/login");
});
