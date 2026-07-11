// js/api.js
// -----------------------------------------------------------------------
// Every network call to the backend lives here. app.js and ui.js never
// call fetch() directly - they call these functions instead, which keeps
// endpoint URLs and error handling in exactly one place.
// -----------------------------------------------------------------------

// If the page is opened straight from the backend (http://localhost:5000)
// relative paths work fine. If it's opened another way - e.g. VS Code's
// "Live Server" extension on port 5500 - the browser has no idea the API
// lives on port 5000, so we point it there explicitly instead.
const API_ORIGIN = window.location.port === "5000" ? "" : "http://localhost:5000";
const API_BASE = `${API_ORIGIN}/api`;

async function handleResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

const api = {
  /** Sends a chat message and gets back the assistant's reply. */
  sendMessage(message, sessionId) {
    return fetch(`${API_BASE}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, sessionId }),
    }).then(handleResponse);
  },

  /** Uploads one or more images and gets back OCR text for each. */
  runOcr(files, sessionId) {
    const formData = new FormData();
    for (const file of files) formData.append("images", file);
    if (sessionId) formData.append("sessionId", sessionId);

    return fetch(`${API_BASE}/ocr`, {
      method: "POST",
      body: formData,
    }).then(handleResponse);
  },

  /** Fetches the list of saved chat sessions for the sidebar. */
  getHistory() {
    return fetch(`${API_BASE}/history`).then(handleResponse);
  },

  /** Fetches all messages + OCR results for one chat session. */
  getChat(sessionId) {
    return fetch(`${API_BASE}/chat/${sessionId}`).then(handleResponse);
  },

  /** Deletes a saved chat session. */
  deleteChat(sessionId) {
    return fetch(`${API_BASE}/history/${sessionId}`, { method: "DELETE" }).then(handleResponse);
  },
};
