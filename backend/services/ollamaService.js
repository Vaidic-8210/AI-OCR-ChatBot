// services/ollamaService.js
// -----------------------------------------------------------------------
// Talks to a locally running Ollama server (https://ollama.com) using the
// qwen2.5:3b model. Ollama must already be running and the model already
// pulled (`ollama pull qwen2.5:3b`) before this will work.
// -----------------------------------------------------------------------

const axios = require("axios");
require("dotenv").config();

const OLLAMA_URL = process.env.OLLAMA_URL || "http://localhost:11434";
const MODEL_NAME = process.env.OLLAMA_MODEL || "qwen2.5:3b";

/**
 * Builds the prompt sent to the model: prior conversation turns, plus any
 * OCR text extracted from images the user uploaded in this session.
 */
function buildPrompt(history, ocrText) {
  const lines = [];

  if (ocrText) {
    lines.push(
      `The following text was extracted from an uploaded image:\n${ocrText}\n`
    );
  }

  for (const msg of history) {
    const role = msg.role === "user" ? "User" : "Assistant";
    lines.push(`${role}: ${msg.content}`);
  }
  lines.push("Assistant:");

  return lines.join("\n");
}

/**
 * Sends a prompt to Ollama and returns the model's reply text.
 * @param {Array<{role: string, content: string}>} history - conversation so far
 * @param {string} [ocrText] - combined OCR text to give the model context, if any
 */
async function getChatReply(history, ocrText = "") {
  const prompt = buildPrompt(history, ocrText);

  try {
    const response = await axios.post(
      `${OLLAMA_URL}/api/generate`,
      { model: MODEL_NAME, prompt, stream: false },
      { timeout: 120000 }
    );

    const data = response.data;
    if (data.response) return data.response;
    if (data.message && data.message.content) return data.message.content;
    return JSON.stringify(data);
  } catch (err) {
    if (err.code === "ECONNREFUSED") {
      throw new Error(
        "Could not reach Ollama. Make sure Ollama is running (`ollama serve`) and the model is pulled (`ollama pull qwen2.5:3b`)."
      );
    }
    throw new Error(`Ollama request failed: ${err.message}`);
  }
}

module.exports = { getChatReply };
