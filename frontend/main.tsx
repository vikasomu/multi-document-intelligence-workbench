import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  UploadCloud,
  FileText,
  ArrowRight,
  X,
  Copy,
  Check,
  ScanSearch,
  FlaskConical,
  ShieldCheck,
  AlignLeft,
  Files,
  Download,
} from "lucide-react";
import type { analyze } from "../backend/analysis.js";
import "./style.css";
type Result = ReturnType<typeof analyze>;
const examples = ["invoice.pdf", "order.txt"];
const prompts = [
  "Find discrepancies across all fields",
  "Compare names, dates and amounts",
  "Extract references and status",
];
function App() {
  const [files, setFiles] = useState<File[]>([]),
    [prompt, setPrompt] = useState(prompts[0]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [result, setResult] = useState<Result>(),
    [copied, setCopied] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  function reset() {
    setResult(undefined);
    setError("");
    setCopied(false);
  }
  function add(next: File[]) {
    reset();
    const all = files.concat(next);
    if (all.length > 4) return setError("Choose up to four files.");
    if (all.some((f) => !/[.](txt|pdf)$/i.test(f.name)))
      return setError("Unsupported format. Choose PDF or TXT.");
    if (all.some((f) => f.size > 1000000))
      return setError("Each file must be 1 MB or smaller.");
    if (new Set(all.map((f) => f.name)).size !== all.length)
      return setError("Use unique filenames.");
    setFiles(all);
  }
  async function samples() {
    setBusy(true);
    try {
      add(
        await Promise.all(
          examples.map(async (name) => {
            const response = await fetch("/samples/" + name);
            if (!response.ok) throw Error();
            return new File([await response.blob()], name);
          }),
        ),
      );
    } catch {
      setError("Could not load samples. Retry shortly.");
    } finally {
      setBusy(false);
    }
  }
  async function run() {
    reset();
    setBusy(true);
    try {
      const body = new FormData();
      files.forEach((f) => body.append("files", f));
      body.append("instruction", prompt);
      const response = await fetch("/api/analyze", { method: "POST", body });
      if (response.status === 413)
        return setError("Upload too large. Reduce file sizes.");
      const data = await response.json();
      if (!response.ok)
        return setError(data.error || "Unable to analyze files.");
      setResult(data);
    } catch {
      setError("Cannot reach analysis service. Please retry.");
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(result!.report);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Allow clipboard access or select and copy the report text.");
    }
  }
  return (
    <>
      <header>
        <div className="wrap bar">
          <span className="brand">
            <i>
              <Layers />
            </i>
            Workbench
          </span>
          <small>
            <ShieldCheck /> Files processed in memory
          </small>
        </div>
      </header>
      <main className="wrap">
        <h1>Multi-Document Intelligence Workbench</h1>
        <p>
          Compare documents, spot discrepancies and trace each finding to its
          source.
        </p>
        <div className="grid">
          <fieldset disabled={busy}>
            <div className="bar">
              <h2>
                <b>1</b> Documents
              </h2>
              <span>{files.length} / 4</span>
            </div>
            <input
              hidden
              type="file"
              accept=".pdf,.txt"
              multiple
              ref={picker}
              onChange={(e) => {
                add(Array.from(e.target.files!));
                e.target.value = "";
              }}
            />
            <button
              className="drop"
              onClick={() => picker.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (!busy) add(Array.from(e.dataTransfer.files));
              }}
            >
              <UploadCloud />
              <strong>
                Drop files or <em>browse</em>
              </strong>
              PDF or TXT · 1 MB per file
            </button>
            {files.map((f) => (
              <div className="file" key={f.name}>
                <FileText />
                {f.name}
                <button
                  aria-label={"Remove " + f.name}
                  onClick={() => {
                    reset();
                    setFiles(files.filter((x) => x !== f));
                  }}
                >
                  <X />
                </button>
              </div>
            ))}
            {!files.length && (
              <button className="link" onClick={samples}>
                <FlaskConical /> Load sample documents
              </button>
            )}
            <hr />
            <h2>
              <b>2</b> Analysis instruction
            </h2>
            <textarea
              aria-label="Analysis instruction"
              maxLength={300}
              value={prompt}
              onChange={(e) => {
                reset();
                setPrompt(e.target.value);
              }}
            />
            <div className="chips">
              {["Discrepancies", "Compare", "Extract"].map((s, i) => (
                <button
                  className={prompt === prompts[i] ? "active" : ""}
                  key={s}
                  onClick={() => {
                    reset();
                    setPrompt(prompts[i]);
                  }}
                >
                  {s}
                </button>
              ))}
            </div>
            <details>
              <summary>Supported instructions and fields</summary>Use compare,
              find discrepancies (conflicts first), or extract. Specify name,
              date, amount, reference, status, currency, address or email. Omit
              field names for all detected fields. Use one Label: value per
              line. Rules compare literal values ignoring case and extra spaces.
              Other instructions are ignored. No AI model is used.
            </details>
            {error && <div role="alert">{error}</div>}
            <button
              className="run"
              disabled={!files.length || !prompt.trim()}
              onClick={run}
            >
              {busy ? "Processing…" : "Run analysis"}
              <ArrowRight />
            </button>
          </fieldset>
          <section aria-live="polite">
            <div className="bar top">
              <h2>
                <AlignLeft /> Analysis report
              </h2>
              <button className="copy" disabled={!result} onClick={copy}>
                {copied ? <Check /> : <Copy />}
                {copied ? "Copied" : "Copy report"}
              </button>
            </div>
            {!result ? (
              <div className="empty">
                <div className="art">
                  <FileText />
                  <ScanSearch />
                </div>
                <h3>
                  {busy
                    ? "Processing documents…"
                    : "Your report will appear here"}
                </h3>
                <p>
                  Add documents and run an analysis to see findings and source
                  citations.
                </p>
              </div>
            ) : (
              <div className="results">
                <h3>{result.mode}</h3>
                <p>Rule-based interpretation · No AI used</p>
                {result.rows.map((r) => (
                  <div className="row" key={r.field}>
                    <div className="bar">
                      <strong>{r.field}</strong>
                      <span className={r.status}>
                        {r.status}
                        {r.missing && r.status !== "Missing"
                          ? " · incomplete"
                          : ""}
                      </span>
                    </div>
                    {r.cells.map((c) => (
                      <div key={c.name}>
                        {c.facts.length ? (
                          c.facts.map((f, i) => (
                            <div className="cite" key={i}>
                              {c.name} · {f.at} <strong>“{f.excerpt}”</strong>
                            </div>
                          ))
                        ) : (
                          <div className="cite">
                            {c.name} <strong>Missing</strong>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
                <h3>
                  <Files /> Extracted facts by document
                </h3>
                {result.rows[0].cells.map((c, i) => (
                  <article key={c.name}>
                    <strong>{c.name}</strong>
                    {result.rows.map((r) => (
                      <div key={r.field}>
                        {r.cells[i].facts.length ? (
                          r.cells[i].facts.map((f, j) => (
                            <p key={j}>
                              {f.at} · “{f.excerpt}”
                            </p>
                          ))
                        ) : (
                          <p>{r.field} · Missing</p>
                        )}
                      </div>
                    ))}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
        <footer>
          Deterministic analysis · Synthetic samples{" "}
          {examples.map((n) => (
            <a key={n} href={"/samples/" + n} download>
              <Download />
              {n}
            </a>
          ))}
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
