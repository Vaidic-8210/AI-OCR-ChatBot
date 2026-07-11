// routes/chatRoutes.js
// -----------------------------------------------------------------------
// Maps HTTP verb + path combinations to controller functions.
// -----------------------------------------------------------------------

const express = require("express");
const router = express.Router();

const {
  sendChatMessage,
  extractTextFromImages,
  getHistory,
  getChatById,
  deleteHistory,
} = require("../controllers/chatController");

const uploadImages = require("../middleware/upload");

router.post("/chat", sendChatMessage);
router.post("/ocr", uploadImages, extractTextFromImages);
router.get("/history", getHistory);
router.get("/chat/:id", getChatById);
router.delete("/history/:id", deleteHistory);

module.exports = router;
