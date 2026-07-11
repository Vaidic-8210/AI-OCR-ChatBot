// server.js
// -----------------------------------------------------------------------
// Entry point: sets up Express, middleware, static file serving for
// both the uploaded images and the frontend itself, then mounts the
// API routes and starts listening.
// -----------------------------------------------------------------------

const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

const { initSchema } = require("./db"); // Connects to PostgreSQL and runs schema.sql on startup

const chatRoutes = require("./routes/chatRoutes");

const app = express();
const PORT = process.env.PORT || 5000;

// ---- Middleware ----
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve uploaded images so the frontend can preview them
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Serve the frontend (index.html, css, js) directly from Express so the
// whole app runs from a single "node server.js" with no separate server needed
app.use(express.static(path.join(__dirname, "..", "frontend")));

// ---- API routes ----
app.use("/api", chatRoutes);

// ---- Fallback error handler (e.g. multer file-type/size errors) ----
app.use((err, req, res, next) => {
  console.error(err.message);
  res.status(400).json({ error: err.message });
});

// ---- Start server only after PostgreSQL is reachable and schema is ready ----
async function start() {
  try {
    await initSchema();
    app.listen(PORT, () => {
      console.log(`✅ AI OCR ChatBot backend running at http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("❌ Could not start server - PostgreSQL connection failed:", err.message);
    process.exit(1);
  }
}

start();
