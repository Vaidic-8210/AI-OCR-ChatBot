-- schema.sql
-- ---------------------------------------------------------------------
-- PostgreSQL schema for AI OCR ChatBot.
-- Run automatically by backend/db.js on every server startup
-- (every statement is idempotent via IF NOT EXISTS).
-- ---------------------------------------------------------------------

-- One row per chat conversation shown in the left sidebar
CREATE TABLE IF NOT EXISTS sessions (
    id          SERIAL PRIMARY KEY,
    title       VARCHAR(255) NOT NULL DEFAULT 'New Chat',
    created_at  TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Every user + assistant message, linked back to its session
CREATE TABLE IF NOT EXISTS messages (
    id          SERIAL PRIMARY KEY,
    session_id  INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    role        VARCHAR(20) NOT NULL CHECK (role IN ('user', 'assistant')),
    content     TEXT NOT NULL,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

-- One row per uploaded image, storing its OCR result
CREATE TABLE IF NOT EXISTS ocr_results (
    id             SERIAL PRIMARY KEY,
    session_id     INTEGER REFERENCES sessions(id) ON DELETE CASCADE,
    image_name     VARCHAR(255) NOT NULL,
    stored_path    VARCHAR(500) NOT NULL,
    extracted_text TEXT,
    created_at     TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id);
CREATE INDEX IF NOT EXISTS idx_ocr_session ON ocr_results(session_id);
