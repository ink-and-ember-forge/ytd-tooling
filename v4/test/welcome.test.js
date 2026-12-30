import { test } from "node:test";
import assert from "node:assert/strict";
import { isNewDay } from "../builder/ui/welcome.js";

test("the builder asks on a new day, not on every visit", () => {
  const morning = new Date(2026, 11, 30, 8, 0).getTime();
  assert.equal(isNewDay(new Date(2026, 11, 29, 23, 59).getTime(), morning), true);
  assert.equal(isNewDay(new Date(2026, 11, 30, 0, 1).getTime(), morning), false);
  assert.equal(isNewDay(null, morning), true); // saved before the time was kept
});
