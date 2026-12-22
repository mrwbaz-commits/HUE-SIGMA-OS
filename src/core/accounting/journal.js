const currencyPattern = /^[A-Z]{3}$/;

export function createJournalEntry({ id, currency, lines } = {}) {
  if (typeof id !== "string" || id.trim().length === 0) {
    throw new TypeError("Journal entry id is required.");
  }
  if (typeof currency !== "string" || !currencyPattern.test(currency)) {
    throw new TypeError("Journal entry currency must be an uppercase ISO 4217 code.");
  }
  if (!Array.isArray(lines) || lines.length < 2) {
    throw new TypeError("A journal entry must contain at least two lines.");
  }

  let debits = 0n;
  let credits = 0n;
  const normalizedLines = lines.map((line, index) => {
    if (
      !line
      || typeof line.accountId !== "string"
      || line.accountId.trim().length === 0
      || !Number.isSafeInteger(line.debitMinor)
      || !Number.isSafeInteger(line.creditMinor)
      || line.debitMinor < 0
      || line.creditMinor < 0
      || (line.debitMinor === 0) === (line.creditMinor === 0)
    ) {
      throw new TypeError(`Journal line ${index + 1} must contain one positive debit or credit in minor units.`);
    }
    debits += BigInt(line.debitMinor);
    credits += BigInt(line.creditMinor);
    return Object.freeze({
      accountId: line.accountId,
      debitMinor: line.debitMinor,
      creditMinor: line.creditMinor,
    });
  });

  if (debits !== credits) {
    throw new RangeError("Journal entry is not balanced: total debits must equal total credits.");
  }

  return Object.freeze({
    id: id.trim(),
    currency,
    lines: Object.freeze(normalizedLines),
    debitTotalMinor: debits.toString(),
    creditTotalMinor: credits.toString(),
  });
}
