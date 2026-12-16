import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const url = process.argv[2] || "http://127.0.0.1:3000";
  await page.goto(url);
  page.setDefaultTimeout(20000);
  const input = page.locator("input[type=file]");
  await input.setInputFiles([
    "public/samples/invoice.pdf",
    "public/samples/order.txt",
  ]);
  const response = page.waitForResponse((r) =>
    r.url().endsWith("/api/analyze"),
  );
  await page.getByText("Run analysis").click();
  const res = await response;
  console.log("API", res.status());
  if (!res.ok()) throw Error((await res.text()).slice(0, 250));
  const data = await res.json();
  assert.equal(data.conflicts, 3);
  await page.getByText("Copy report").click();
  await page.getByText("Copied").waitFor();
  const report = await page.evaluate(() => navigator.clipboard.readText());
  assert.equal(report, data.report);
  for (const s of [
    "invoice.pdf, page 1",
    "order.txt, line 6",
    "Amount: USD 4,980",
    "Amount: USD 4,800",
    "Status: Missing",
    "Reference: Match",
  ])
    assert.ok(report.includes(s), s);
  assert.equal(await page.locator(".Discrepancy").count(), 3);
  console.log("Verified discrepancies, citations and clipboard");
  await page.setViewportSize({ width: 375, height: 812 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await input.setInputFiles({
    name: "bad.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("test"),
  });
  console.log(await page.getByRole("alert").innerText());
  assert.match(await page.getByRole("alert").innerText(), /Unsupported format/);
  await page.reload();
  await input.setInputFiles({
    name: "bad.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("invalid"),
  });
  await page.getByText("Run analysis").click();
  assert.match(await page.getByRole("alert").innerText(), /Invalid PDF/);
  console.log("Mobile width and invalid PDF passed");
} finally {
  await browser.close();
}
