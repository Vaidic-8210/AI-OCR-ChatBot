// services/pythonOCRService.js
// -----------------------------------------------------------------------
// Bridges Node and Python: for each uploaded image we spawn
// `python ocr.py <imagePath>` and read back a JSON line with the
// extracted text. Keeping OCR in Python (via pytesseract) mirrors
// exactly what the original Streamlit app did, so results stay identical.
// -----------------------------------------------------------------------

const { spawn } = require("child_process");
const path = require("path");
require("dotenv").config();

const PYTHON_PATH = process.env.PYTHON_PATH || "python";
const OCR_SCRIPT = path.join(__dirname, "..", "python", "ocr.py");

/**
 * Runs OCR on a single image file.
 * @param {string} imagePath - Absolute path to the uploaded image on disk.
 * @returns {Promise<string>} The extracted text (empty string if none found).
 */
function runOcrOnImage(imagePath) {
  return new Promise((resolve, reject) => {
    const child = spawn(PYTHON_PATH, [OCR_SCRIPT, imagePath]);

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => (stdout += chunk.toString()));
    child.stderr.on("data", (chunk) => (stderr += chunk.toString()));

    child.on("error", (err) => {
      // Usually means Python isn't installed or PYTHON_PATH is wrong
      reject(new Error(`Failed to start Python process: ${err.message}`));
    });

    child.on("close", () => {
      try {
        const result = JSON.parse(stdout.trim());
        if (result.success) {
          resolve(result.text || "");
        } else {
          reject(new Error(result.error || "OCR failed"));
        }
      } catch (parseErr) {
        reject(new Error(stderr || "Could not parse OCR output"));
      }
    });
  });
}

/**
 * Runs OCR on a batch of uploaded images (multer file objects).
 * Each image is processed independently so one bad image doesn't
 * block the rest of the batch.
 */
async function runOcrOnImages(files) {
  const results = [];

  for (const file of files) {
    try {
      const text = await runOcrOnImage(file.path);
      results.push({
        imageName: file.originalname,
        storedPath: file.path,
        text,
        success: true,
      });
    } catch (err) {
      results.push({
        imageName: file.originalname,
        storedPath: file.path,
        text: "",
        success: false,
        error: err.message,
      });
    }
  }

  return results;
}

module.exports = { runOcrOnImage, runOcrOnImages };
