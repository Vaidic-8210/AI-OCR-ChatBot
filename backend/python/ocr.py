"""
ocr.py
----------------------------------------------------------------------
Small, single-purpose script: it receives ONE image path as a command
line argument, runs pytesseract on it, and prints the result as JSON
to stdout. The Node backend (services/pythonOCRService.js) spawns this
script once per uploaded image and reads that JSON back.

Usage:
    python ocr.py path/to/image.png

Output (stdout):
    {"success": true, "text": "...extracted text..."}
    or
    {"success": false, "error": "message"}
----------------------------------------------------------------------
"""

import sys
import json

from PIL import Image
import pytesseract


def extract_text(image_path: str) -> str:
    image = Image.open(image_path)
    # Convert to RGB so formats like PNG-with-alpha don't confuse Tesseract
    if image.mode != "RGB":
        image = image.convert("RGB")
    return pytesseract.image_to_string(image).strip()


def main():
    if len(sys.argv) < 2:
        print(json.dumps({"success": False, "error": "No image path provided"}))
        sys.exit(1)

    image_path = sys.argv[1]

    try:
        text = extract_text(image_path)
        print(json.dumps({"success": True, "text": text}))
    except Exception as exc:  # noqa: BLE001 - we want to report any failure back to Node
        print(json.dumps({"success": False, "error": str(exc)}))
        sys.exit(1)


if __name__ == "__main__":
    main()
