// db.js
// -----------------------------------------------------------------------
// PostgreSQL connection pool + schema bootstrap.
// Reads connection details from environment variables (see .env.example),
// so the same code works whether Postgres is running on your machine or
// inside a Docker container (DB_HOST just changes from "localhost" to
// the docker-compose service name "db").
// -----------------------------------------------------------------------

const { Pool } = require("pg");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME || "ai_ocr_chatbot",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "dbmsvaidic91067*",
  max: 10, // connection pool size
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

// Log (but don't crash on) errors from idle clients in the pool
pool.on("error", (err) => {
  console.error("Unexpected PostgreSQL client error:", err.message);
});

/**
 * Runs database/schema.sql against the pool. Safe to call every time the
 * server starts - every statement in schema.sql uses IF NOT EXISTS.
 * Retries a few times because in Docker Compose the app container can
 * start slightly before Postgres is ready to accept connections.
 */
async function initSchema(retries = 10, delayMs = 2000) {
  const schemaPath = path.join(__dirname, "..", "database", "schema.sql");
  const schema = fs.readFileSync(schemaPath, "utf8");

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await pool.query(schema);
      console.log("✅ PostgreSQL schema ready");
      return;
    } catch (err) {
      console.log(
        `⏳ Waiting for PostgreSQL (attempt ${attempt}/${retries}): ${err.message}`
      );
      if (attempt === retries) throw err;
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

module.exports = { pool, initSchema };
