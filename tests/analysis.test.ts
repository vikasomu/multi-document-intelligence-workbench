import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "../backend/parse.js";
import { analyze } from "../backend/analysis.js";
test("sample discrepancies retain actual PDF and TXT evidence", async () => {
  const docs = await Promise.all(
    ["invoice.pdf", "order.txt"].map((n) =>
      parse(n, readFileSync("public/samples/" + n)),
    ),
  );
  const result = analyze(docs, "Find discrepancies");
  assert.equal(result.conflicts, 3);
  const amount = result.rows.find((r) => r.field === "Amount")!;
  assert.equal(amount.status, "Discrepancy");
  assert.deepEqual(
    amount.cells.flatMap((c) =>
      c.facts.map((f) => [f.source, f.at, f.excerpt]),
    ),
    [
      ["invoice.pdf", "page 1", "Amount: USD 4,980"],
      ["order.txt", "line 6", "Amount: USD 4,800"],
    ],
  );
  assert.equal(
    result.rows.find((r) => r.field === "Status")?.status,
    "Missing",
  );
  assert.equal(analyze(docs, "Compare references").rows[0].status, "Match");
});
test("invalid uploads rejected", async () => {
  for (const [name, data] of [
    ["x.pdf", "%PDF-broken"],
    ["x.txt", "  "],
    ["x.csv", "Name: Example"],
    ["large.txt", "a".repeat(50001)],
  ])
    await assert.rejects(parse(name, Buffer.from(data)), {
      name: "Error",
      message: new RegExp(name),
    });
});

test("compound labels and field selection keep identities separate", async () => {
  const doc = await parse(
    "custom.txt",
    Buffer.from(
      "Customer name: Cedar\nCustomer ID: C-42\nPayment date: 2026-01-01",
    ),
  );
  const result = analyze([doc], "Extract reference and date");
  assert.deepEqual(
    result.rows.map((r) => r.cells[0].facts[0].value),
    ["2026-01-01", "C-42"],
  );
  assert.ok(!result.report.includes("Cedar"));
});
