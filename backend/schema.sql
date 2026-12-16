CREATE TABLE IF NOT EXISTS analysis_runs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  documents smallint NOT NULL CHECK (documents BETWEEN 1 AND 4),
  fields integer NOT NULL,
  conflicts integer NOT NULL
);
