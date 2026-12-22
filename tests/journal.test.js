import test from "node:test";
import assert from "node:assert/strict";
import { createJournalEntry } from "../src/core/accounting/journal.js";

test("journal entry accepts balanced minor-unit debits and credits", () => {
  const entry = createJournalEntry({
    id: "entry-1",
    currency: "USD",
    lines: [
      { accountId: "cash", debitMinor: 1250, creditMinor: 0 },
      { accountId: "revenue", debitMinor: 0, creditMinor: 1250 },
    ],
  });
  assert.equal(entry.debitTotalMinor, "1250");
  assert.equal(entry.creditTotalMinor, "1250");
  assert.equal(Object.isFrozen(entry.lines), true);
});

test("journal entry rejects unbalanced, ambiguous, and unsafe line amounts", () => {
  const base = {
    id: "entry-2",
    currency: "EUR",
    lines: [
      { accountId: "cash", debitMinor: 1250, creditMinor: 0 },
      { accountId: "revenue", debitMinor: 0, creditMinor: 1249 },
    ],
  };
  assert.throws(() => createJournalEntry(base), /not balanced/);
  assert.throws(() => createJournalEntry({
    ...base,
    lines: [
      { accountId: "cash", debitMinor: 1, creditMinor: 1 },
      { accountId: "revenue", debitMinor: 0, creditMinor: 2 },
    ],
  }), /one positive debit or credit/);
  assert.throws(() => createJournalEntry({
    ...base,
    lines: [
      { accountId: "cash", debitMinor: Number.MAX_SAFE_INTEGER + 1, creditMinor: 0 },
      { accountId: "revenue", debitMinor: 0, creditMinor: Number.MAX_SAFE_INTEGER + 1 },
    ],
  }), /one positive debit or credit/);
});
