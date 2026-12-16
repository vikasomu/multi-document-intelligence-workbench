import express from "express";
import multer from "multer";
import pg from "pg";
import { analyze, InputError } from "../backend/analysis.js";
import { parse } from "../backend/parse.js";
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 2,
  connectionTimeoutMillis: 10000,
  allowExitOnIdle: true,
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 4, fileSize: 1000001, fields: 1, fieldSize: 800 },
}).array("files", 4);
const api = express();
api.disable("x-powered-by");
api.post("/api/analyze", (req, res) => {
  res.set("Cache-Control", "no-store");
  upload(req, res, async (err) => {
    try {
      if (err)
        throw new InputError(
          "Send 1–4 PDF or TXT files up to 1 MB each and an instruction under 800 bytes.",
        );
      const files = req.files as Express.Multer.File[];
      const instruction = req.body?.instruction;
      if (
        !files?.length ||
        typeof instruction !== "string" ||
        !instruction.trim()
      )
        throw new InputError("Choose files and enter an instruction.");
      const docs: Awaited<ReturnType<typeof parse>>[] = [];
      for (const file of files) {
        const name = file.originalname;
        if (
          name.length > 120 ||
          /[\x00-\x1f]/.test(name) ||
          docs.some((d) => d.name === name)
        )
          throw new InputError(
            "Use distinct filenames under 120 characters without control characters.",
          );
        if (file.size > 1000000)
          throw new InputError("Each file must be 1 MB or smaller.");
        docs.push(await parse(name, file.buffer));
      }
      const result = analyze(docs, instruction.trim());
      await pool.query(
        "INSERT INTO analysis_runs(documents,fields,conflicts) VALUES ($1,$2,$3)",
        [docs.length, result.rows.length, result.conflicts],
      );
      res.json(result);
    } catch (e) {
      if (e instanceof InputError) res.status(400).json({ error: e.message });
      else
        res
          .status(503)
          .json({
            error:
              "Analysis unavailable. Retry shortly or check the database connection.",
          });
    }
  });
});
export default api;
