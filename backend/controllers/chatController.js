// controllers/chatController.js
// -----------------------------------------------------------------------
// All request handling logic lives here. Routes just point HTTP verbs
// and paths at these functions; these functions talk to the database
// (PostgreSQL, via the shared pool) and the two services (Ollama +
// Python OCR).
// -----------------------------------------------------------------------

const { pool } = require("../db");
const { getChatReply } = require("../services/ollamaService");
const { runOcrOnImages } = require("../services/pythonOCRService");

// Small helper: makes a short chat title from the first user message
function makeTitle(text) {
  const trimmed = text.trim();
  return trimmed.length > 30 ? trimmed.slice(0, 30) + "..." : trimmed || "New Chat";
}

// -------------------------------------------------------------------
// POST /api/chat
// Body: { message: string, sessionId?: number }
// Sends the message to Ollama, saves both messages, returns the reply.
// -------------------------------------------------------------------
async function sendChatMessage(req, res) {
  try {
    const { message, sessionId } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ error: "Message text is required" });
    }

    let currentSessionId = sessionId;
    let isNewSession = false;

    // Create a new session if this is the first message of a new chat
    if (!currentSessionId) {
      const insert = await pool.query(
        "INSERT INTO sessions (title) VALUES ($1) RETURNING id",
        [makeTitle(message)]
      );
      currentSessionId = insert.rows[0].id;
      isNewSession = true;
    }

    // If this session already existed (e.g. it was created when an image was
    // uploaded) but has no messages yet, give it a real title now
    if (!isNewSession) {
      const countResult = await pool.query(
        "SELECT COUNT(*) AS count FROM messages WHERE session_id = $1",
        [currentSessionId]
      );
      if (Number(countResult.rows[0].count) === 0) {
        await pool.query("UPDATE sessions SET title = $1 WHERE id = $2", [
          makeTitle(message),
          currentSessionId,
        ]);
      }
    }

    // Save the user's message
    await pool.query(
      "INSERT INTO messages (session_id, role, content) VALUES ($1, 'user', $2)",
      [currentSessionId, message]
    );

    // Pull prior conversation for context
    const historyResult = await pool.query(
      "SELECT role, content FROM messages WHERE session_id = $1 ORDER BY id ASC",
      [currentSessionId]
    );
    const history = historyResult.rows;

    // Pull any OCR text captured for this session to give the model context
    const ocrResult = await pool.query(
      "SELECT extracted_text FROM ocr_results WHERE session_id = $1 AND extracted_text != ''",
      [currentSessionId]
    );
    const ocrText = ocrResult.rows.map((r) => r.extracted_text).join("\n\n");

    const reply = await getChatReply(history, ocrText);

    // Save the assistant's reply
    await pool.query(
      "INSERT INTO messages (session_id, role, content) VALUES ($1, 'assistant', $2)",
      [currentSessionId, reply]
    );

    // Keep the session's updated_at fresh (moves it to the top of the sidebar)
    await pool.query("UPDATE sessions SET updated_at = NOW() WHERE id = $1", [
      currentSessionId,
    ]);

    res.json({ sessionId: currentSessionId, reply });
  } catch (err) {
    console.error("sendChatMessage error:", err.message);
    res.status(500).json({ error: err.message });
  }
}

// -------------------------------------------------------------------
// POST /api/ocr
// multipart/form-data with field "images" (one or more files)
// Optional field "sessionId" to attach results to an existing chat.
// -------------------------------------------------------------------
async function extractTextFromImages(req, res) {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: "No images were uploaded" });
    }

    let sessionId = req.body.sessionId || null;

    // If no chat session exists yet (image uploaded before any message was
    // sent), create one now so the OCR text has somewhere to attach to,
    // and the frontend can reuse the same session for the next chat message.
    if (!sessionId) {
      const firstImageName = req.files[0].originalname;
      const insert = await pool.query(
        "INSERT INTO sessions (title) VALUES ($1) RETURNING id",
        [`Image: ${firstImageName}`]
      );
      sessionId = insert.rows[0].id;
    }

    const results = await runOcrOnImages(req.files);

    const saved = [];
    for (const r of results) {
      const insert = await pool.query(
        "INSERT INTO ocr_results (session_id, image_name, stored_path, extracted_text) VALUES ($1, $2, $3, $4) RETURNING id",
        [sessionId, r.imageName, r.storedPath, r.text]
      );
      saved.push({
        id: insert.rows[0].id,
        imageName: r.imageName,
        text: r.text,
        success: r.success,
        error: r.error || null,
        // Relative URL the frontend can use to preview the uploaded image
        imageUrl: `/uploads/${r.storedPath.split(/[\\/]/).pop()}`,
      });
    }

    res.json({ sessionId, results: saved });
  } catch (err) {
    console.error("extractTextFromImages error:", err.message);
    res.status(500).json({ error: err.message });
  }
}

// -------------------------------------------------------------------
// GET /api/history
// Returns every saved chat session, most recently updated first.
// -------------------------------------------------------------------
async function getHistory(req, res) {
  try {
    const result = await pool.query(
      "SELECT id, title, created_at, updated_at FROM sessions ORDER BY updated_at DESC"
    );
    res.json({ sessions: result.rows });
  } catch (err) {
    console.error("getHistory error:", err.message);
    res.status(500).json({ error: err.message });
  }
}

// -------------------------------------------------------------------
// GET /api/chat/:id
// Returns every message for one chat session.
// -------------------------------------------------------------------
async function getChatById(req, res) {
  try {
    const { id } = req.params;
    const sessionResult = await pool.query("SELECT * FROM sessions WHERE id = $1", [id]);
    const session = sessionResult.rows[0];

    if (!session) {
      return res.status(404).json({ error: "Chat session not found" });
    }

    const messagesResult = await pool.query(
      "SELECT role, content, created_at FROM messages WHERE session_id = $1 ORDER BY id ASC",
      [id]
    );

    const ocrResult = await pool.query(
      "SELECT image_name, extracted_text, stored_path FROM ocr_results WHERE session_id = $1 ORDER BY id ASC",
      [id]
    );
    const ocrResults = ocrResult.rows.map((r) => ({
      imageName: r.image_name,
      text: r.extracted_text,
      imageUrl: `/uploads/${r.stored_path.split(/[\\/]/).pop()}`,
    }));

    res.json({ session, messages: messagesResult.rows, ocrResults });
  } catch (err) {
    console.error("getChatById error:", err.message);
    res.status(500).json({ error: err.message });
  }
}

// -------------------------------------------------------------------
// DELETE /api/history/:id
// Deletes a chat session (messages + ocr_results cascade automatically).
// -------------------------------------------------------------------
async function deleteHistory(req, res) {
  try {
    const { id } = req.params;
    const result = await pool.query("DELETE FROM sessions WHERE id = $1", [id]);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Chat session not found" });
    }

    res.json({ success: true });
  } catch (err) {
    console.error("deleteHistory error:", err.message);
    res.status(500).json({ error: err.message });
  }
}

module.exports = {
  sendChatMessage,
  extractTextFromImages,
  getHistory,
  getChatById,
  deleteHistory,
};
