-- Dossier de projet : le prospect complète ses réponses et dépose ses fichiers
-- après le formulaire de /cadeau (page /cadeau/dossier/#<token>).
-- Uniquement des créations : peut être rejoué sans risque.
CREATE TABLE IF NOT EXISTS project_briefs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id   INTEGER UNIQUE NOT NULL,     -- contact_requests.id
  token        TEXT UNIQUE NOT NULL,        -- lien secret du prospect
  answers      TEXT NOT NULL DEFAULT '{}',  -- JSON { idDuChamp: texte | [choix] }
  created_at   TEXT NOT NULL,
  updated_at   TEXT,
  submitted_at TEXT,
  link_sent_at TEXT,
  ip           TEXT
);
CREATE TABLE IF NOT EXISTS brief_files (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  brief_id   INTEGER NOT NULL REFERENCES project_briefs(id) ON DELETE CASCADE,
  slot       TEXT NOT NULL,                 -- champ « fichiers » du dossier
  name       TEXT NOT NULL,
  r2_key     TEXT NOT NULL,
  size       INTEGER DEFAULT 0,
  mime_type  TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_brief_files_brief ON brief_files(brief_id);
