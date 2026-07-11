// js/app.js
// -----------------------------------------------------------------------
// Owns application state (current session, cached history, theme) and
// wires up every event listener. Talks to the backend through api.js and
// updates the screen through ui.js - it never touches fetch() or the DOM
// directly itself.
// -----------------------------------------------------------------------

const state = {
  sessionId: null, // null until the first message of a new chat is sent
  sessions: [], // cached sidebar list
  searchTerm: "",
};

// ---------------------------------------------------------------------
// History (sidebar)
// ---------------------------------------------------------------------
async function loadHistory() {
  try {
    const { sessions } = await api.getHistory();
    state.sessions = sessions;
    ui.renderHistory(state.sessions, state.sessionId, state.searchTerm);
  } catch (err) {
    ui.toast(err.message, "error");
  }
}

async function openChat(sessionId) {
  try {
    const { session, messages, ocrResults } = await api.getChat(sessionId);
    state.sessionId = session.id;
    ui.setChatTitle(session.title);
    ui.renderMessages(messages);
    ui.clearOcrPanel();
    for (const r of ocrResults) {
      const thumb = ui.addScanningThumb(API_ORIGIN + r.imageUrl);
      ui.finishScanningThumb(thumb, API_ORIGIN + r.imageUrl);
      ui.appendOcrText(r.imageName, r.text);
    }
    ui.renderHistory(state.sessions, state.sessionId, state.searchTerm);
    ui.toggleSidebar(false);
  } catch (err) {
    ui.toast(err.message, "error");
  }
}

function startNewChat() {
  state.sessionId = null;
  ui.setChatTitle("New chat");
  ui.showEmptyState();
  ui.clearOcrPanel();
  ui.renderHistory(state.sessions, null, state.searchTerm);
  ui.toggleSidebar(false);
  dom.userInput.value = "";
  dom.userInput.focus();
}

async function deleteChat(sessionId) {
  try {
    await api.deleteChat(sessionId);
    if (state.sessionId === Number(sessionId)) {
      startNewChat();
    }
    await loadHistory();
  } catch (err) {
    ui.toast(err.message, "error");
  }
}

// ---------------------------------------------------------------------
// Sending a chat message
// ---------------------------------------------------------------------
async function sendMessage() {
  const text = dom.userInput.value.trim();
  if (!text) return;

  dom.userInput.value = "";
  ui.autoGrowTextarea(dom.userInput);
  ui.appendMessage("user", text, new Date().toISOString());

  const typingRow = ui.appendTypingIndicator();
  ui.setSending(true);

  try {
    const { sessionId, reply } = await api.sendMessage(text, state.sessionId);
    state.sessionId = sessionId;
    ui.resolveTypingIndicator(typingRow, reply, new Date().toISOString());
    await loadHistory(); // refresh sidebar titles/order
    ui.setChatTitle(document.querySelector(".chat-history-item.active .chat-item-title")?.textContent || dom.chatTitle.textContent);
  } catch (err) {
    ui.resolveTypingIndicator(typingRow, `⚠️ ${err.message}`, new Date().toISOString());
    ui.toast(err.message, "error");
  } finally {
    ui.setSending(false);
  }
}

// ---------------------------------------------------------------------
// Image upload + OCR
// ---------------------------------------------------------------------
async function handleImageSelection(fileList) {
  const files = Array.from(fileList || []);
  if (files.length === 0) return;

  // Show a scanning thumbnail immediately for each image (instant feedback)
  const thumbEls = files.map((file) => ui.addScanningThumb(URL.createObjectURL(file)));

  try {
    const { sessionId, results } = await api.runOcr(files, state.sessionId);
    const isNewSession = sessionId && sessionId !== state.sessionId;
    if (sessionId) state.sessionId = sessionId;

    results.forEach((result, i) => {
      const fullUrl = result.imageUrl ? API_ORIGIN + result.imageUrl : thumbEls[i]?.querySelector("img").src;
      if (thumbEls[i]) ui.finishScanningThumb(thumbEls[i], fullUrl);

      if (result.success) {
        ui.appendOcrText(result.imageName, result.text);
      } else {
        ui.appendOcrText(result.imageName, `⚠️ OCR failed: ${result.error}`);
      }
    });

    // The backend creates a session as soon as an image is uploaded (so the
    // OCR text has somewhere to attach to) - reflect that in the sidebar
    // and topbar right away instead of waiting for the first chat message.
    if (isNewSession) {
      await loadHistory();
      const activeTitle = document.querySelector(".chat-history-item.active .chat-item-title")?.textContent;
      if (activeTitle) ui.setChatTitle(activeTitle);
    }

    ui.toast(`${results.length} image(s) processed`, "success");
  } catch (err) {
    thumbEls.forEach((t) => t.classList.remove("scanning"));
    ui.toast(err.message, "error");
  }
}

// ---------------------------------------------------------------------
// Theme
// ---------------------------------------------------------------------
function applyTheme(theme) {
  document.body.classList.toggle("theme-light", theme === "light");
  document.getElementById("themeIcon").textContent = theme === "light" ? "☀️" : "🌙";
  localStorage.setItem("ocrchat-theme", theme);
}

function toggleTheme() {
  const isLight = document.body.classList.contains("theme-light");
  applyTheme(isLight ? "dark" : "light");
}

// ---------------------------------------------------------------------
// Event wiring
// ---------------------------------------------------------------------
document.getElementById("newChatBtn").addEventListener("click", startNewChat);

document.getElementById("openSidebarBtn").addEventListener("click", () => ui.toggleSidebar(true));
document.getElementById("closeSidebarBtn").addEventListener("click", () => ui.toggleSidebar(false));
dom.sidebarOverlay.addEventListener("click", () => ui.toggleSidebar(false));

document.getElementById("searchChats").addEventListener("input", (e) => {
  state.searchTerm = e.target.value;
  ui.renderHistory(state.sessions, state.sessionId, state.searchTerm);
});

dom.chatHistoryList.addEventListener("click", (e) => {
  const deleteId = e.target.dataset.deleteId;
  if (deleteId) {
    e.stopPropagation();
    deleteChat(deleteId);
    return;
  }
  const item = e.target.closest(".chat-history-item[data-id]");
  if (item) openChat(item.dataset.id);
});

document.getElementById("themeToggleBtn").addEventListener("click", toggleTheme);

document.getElementById("sendBtn").addEventListener("click", sendMessage);
dom.userInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});
dom.userInput.addEventListener("input", () => ui.autoGrowTextarea(dom.userInput));

document.getElementById("uploadBtn").addEventListener("click", () => {
  document.getElementById("imageInput").click();
});
document.getElementById("imageInput").addEventListener("change", (e) => {
  handleImageSelection(e.target.files);
  e.target.value = ""; // allow re-selecting the same file later
});

document.getElementById("clearOcrBtn").addEventListener("click", () => ui.clearOcrPanel());

document.getElementById("modalCloseBtn").addEventListener("click", ui.closeImageModal);
dom.imageModal.addEventListener("click", (e) => {
  if (e.target === dom.imageModal) ui.closeImageModal();
});

// ---------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------
(function init() {
  applyTheme(localStorage.getItem("ocrchat-theme") || "dark");
  loadHistory();
  dom.userInput.focus();
})();
