export type Source = { name: string; lines: { at: string; text: string }[] };
export class InputError extends Error {}
const fields = {
  Name: "name|client|customer|vendor|supplier|applicant|recipient|company|buyer|seller",
  Date: "date|issued|due|effective|signed",
  Amount: "amount|total|price|balance|cost|sum|payment",
  Reference: "reference|id|number|ref|invoice no|order no",
  Currency: "currency",
  Status: "status",
  Address: "address",
  Email: "email",
};
const matches = (text: string, pattern: string) =>
  new RegExp("\\b(?:" + pattern + ")s?\\b", "i").test(text);
const labels = Object.keys(fields) as (keyof typeof fields)[];
type Label = (typeof labels)[number];
function extract(doc: Source) {
  const facts = [] as {
    field: Label;
    value: string;
    source: string;
    at: string;
    excerpt: string;
  }[];
  for (const { at, text } of doc.lines) {
    const pair = text.match(/^([\w .#-]{1,48}?)\s*(?::|=|\s-\s)\s*(.+)$/);
    if (!pair) continue;
    // Prefer a specific trailing label ("Customer ID", "Payment Date").
    const field =
      labels.find((k) =>
        new RegExp("\\b(?:" + fields[k] + ")\\s*$", "i").test(pair[1]),
      ) ?? labels.find((k) => matches(pair[1], fields[k]));
    const value = pair[2].trim();
    if (
      !field ||
      /^(?:n\/?a|unknown|missing|none|null|not provided|-+)$/i.test(value)
    )
      continue;
    if (value.length > 180)
      throw new InputError(
        doc.name + " • " + at + ": shorten the field to 180 characters.",
      );
    facts.push({ field, value, source: doc.name, at, excerpt: text });
    if (facts.length > 100)
      throw new InputError(
        doc.name + ": use a shorter document (100 findings maximum).",
      );
  }
  return facts;
}
export function analyze(docs: Source[], instruction: string) {
  const requested = labels.filter((k) => matches(instruction, fields[k]));
  const differences = /discrep|differ|conflict|mismatch|inconsisten/i.test(
    instruction,
  );
  const extractOnly =
    /extract|list|show|find/i.test(instruction) &&
    !differences &&
    !/compar/i.test(instruction);
  if (
    !requested.length &&
    !differences &&
    !/compar|extract|list fields/i.test(instruction)
  )
    throw new InputError(
      "Try “Compare names, dates and amounts” or “Extract all fields”.",
    );
  const records = docs.map((doc) => ({ name: doc.name, facts: extract(doc) }));
  const selected = requested.length
    ? requested
    : labels.filter((k) =>
        records.some((d) => d.facts.some((f) => f.field === k)),
      );
  if (!selected.length)
    throw new InputError(
      "No supported fields found. Use one field per line, e.g. Name: Willow Studio.",
    );
  const rows = selected.map((field) => {
    const cells = records.map((d) => ({
      name: d.name,
      facts: d.facts.filter((f) => f.field === field),
    }));
    const values = cells.map(
      (c) =>
        new Set(c.facts.map((f) => f.value.toLowerCase().replace(/\s+/g, " "))),
    );
    const present = values.filter((s) => s.size);
    const missing = present.length !== docs.length;
    const status = present.some((s) => s.size > 1)
      ? "Ambiguous"
      : new Set(present.flatMap((s) => [...s])).size > 1
        ? "Discrepancy"
        : missing
          ? "Missing"
          : docs.length === 1
            ? "Extracted"
            : "Match";
    return { field, status, missing, cells };
  });
  if (differences)
    rows.sort(
      (a, b) =>
        Number(b.status === "Discrepancy") - Number(a.status === "Discrepancy"),
    );
  const mode = differences
    ? "Discrepancy review"
    : extractOnly
      ? "Field extraction"
      : "Comparison";
  const conflicts = rows.filter((r) => r.status === "Discrepancy").length;
  const report = [
    mode + " (deterministic rules)",
    instruction,
    "",
    "Interpretation • No AI used",
    ...rows.map(
      (r) =>
        r.field +
        ": " +
        r.status +
        (r.missing && r.status !== "Missing" ? " • incomplete" : ""),
    ),
    "",
    "Extracted facts",
    ...records.flatMap((d, i) => [
      "",
      d.name,
      ...rows.flatMap((r) =>
        r.cells[i].facts.length
          ? r.cells[i].facts.map(
              (f) =>
                f.field +
                ": " +
                f.value +
                " [" +
                f.source +
                ", " +
                f.at +
                "] “" +
                f.excerpt +
                "”",
            )
          : [r.field + ": Missing in " + d.name],
      ),
    ]),
  ].join("\n");
  return { rows, mode, conflicts, report };
}
