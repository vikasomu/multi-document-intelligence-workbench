# Multi-Document Intelligence Workbench

[Open the live demo](https://multi-document-intelligence-workben-eight.vercel.app) · BOIT Global take-home

Choose **Load sample documents**, keep **Find discrepancies across all fields**, then run the analysis and copy the report. The synthetic [invoice](public/samples/invoice.pdf) and [order](public/samples/order.txt) disagree on name, date and amount. Compare USD 4,980 on invoice page 1 with USD 4,800 on order line 6. The reference matches and the invoice lacks a status.

## Run locally

Use Node.js 24, npm and a running PostgreSQL server. From the repository root, create a fresh local database and adjust the example URL in .env if your local credentials differ.

```sh
npm ci
createdb workbench
cp .env.example .env
# For a custom connection, pass the same URL to psql instead of workbench.
psql -v ON_ERROR_STOP=1 -d workbench -f backend/schema.sql
npm run check
npm test
npm run build
npm start
```

Open http://127.0.0.1:3000. Unit tests read the sample files without a database. With Google Chrome installed and the server running, run `node tests/browser.mjs` in a second terminal. An optional URL argument targets a deployment. The test uses a fresh browser context and writes the synthetic report to its clipboard.

## Stated requirements

- Separate React and Node.js TypeScript layers with PostgreSQL. Accept multiple PDF and TXT files and a user instruction.
- Extract facts independently with source locations and excerpts. Compare findings, identify gaps, separate interpretations and allow copying.
- Validate uploads, minimize retained data, supply synthetic examples, test discrepancies and publish a working demo. A deterministic analyzer is permitted.

## Implementation decisions made by Codex

- Vite builds the React client in `frontend/`. Express exposes `POST /api/analyze` in `api/analyze.ts` for both local Node and Vercel. Send multipart fields called `files` and `instruction`.
- Multer buffers uploads in memory. PDF.js groups text by page and baseline. TXT uses UTF-8 line numbers. Each document becomes a separate collection of cited facts before comparison. The report groups evidence by field and by filename.
- Neon PostgreSQL persists one row per completed run with an ID, timestamp and counts of documents, fields and conflicts. An insert failure returns a service error. The app has no report history. For a fresh Vercel deployment, apply the schema, configure DATABASE_URL on the server and deploy from the root with `npx vercel deploy --prod`.
- Deterministic rules run without an LLM or API key. Status labels are rule-based interpretations. Quoted excerpts are extracted facts.

## Instructions and limitations

Try **Compare names, dates and amounts** or **Extract reference and status**. Discrepancy requests sort conflicts first. Extraction limits the output to requested fields and retains a comparison when possible. With no recognized field selector, all detected fields appear. Explicitly requested absent fields are marked missing.

Use one labeled value per line, such as `Amount: USD 75`. Supported categories are name, date, amount, reference, currency, status, address and email. Common aliases map to those categories. Values ignore case and repeated whitespace. Different date formats or currency spellings can produce false conflicts. Multiple distinct values in one category within a document are ambiguous. Rules cannot reliably distinguish roles, interpret arbitrary prose, read scans or reconstruct complex tables. Unrecognized prompt clauses may be ignored.

## Security and production work

Use synthetic data on the public demo. Limits per request are four uniquely named files of up to 1 MB each. Each document allows 30 PDF pages, 50,000 extracted characters including line separators, 100 findings and 180 characters per value. The API checks PDF headers and parsing, UTF-8 text and empty inputs. One invalid file rejects the batch. Application code neither logs document contents nor saves raw files, filenames, instructions or reports. Responses use no-store. Keep .env local.

Before handling sensitive data, add authentication, tenant isolation, rate limits, sandboxed parsing with CPU and memory budgets, and retention controls for metrics and infrastructure logs. Add OCR, typed field normalization and an evaluated extraction model with evidence validation.

## Assistance disclosure

OpenAI Codex implemented the application, authored the synthetic samples, tests and documentation, and performed Git, deployment and browser verification steps under the requester's instructions. The implementation choices above are attributed to Codex. Personal design rationale and the walkthrough remain for the submitter to review and provide.
