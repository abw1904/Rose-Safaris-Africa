import test from "node:test";
import assert from "node:assert/strict";
import { parseMessageIds, resolveThreadRoot } from "./email-thread";

test("parses Message-ID values from References", () => {
  assert.deepEqual(
    parseMessageIds("<root@example.com> <reply@example.com>"),
    ["<root@example.com>", "<reply@example.com>"],
  );
});

test("uses the first References Message-ID as the thread root", () => {
  assert.equal(
    resolveThreadRoot("<current@example.com>", {
      References: "<root@example.com> <middle@example.com>",
    }),
    "<root@example.com>",
  );
});

test("falls back to In-Reply-To when References is absent", () => {
  assert.equal(
    resolveThreadRoot("<current@example.com>", {
      "In-Reply-To": "<parent@example.com>",
    }),
    "<parent@example.com>",
  );
});

test("uses the current Message-ID for a new thread", () => {
  assert.equal(
    resolveThreadRoot("<new@example.com>", undefined),
    "<new@example.com>",
  );
});
