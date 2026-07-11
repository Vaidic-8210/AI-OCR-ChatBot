// js/ui.js
// -----------------------------------------------------------------------
// Pure DOM helpers: given some data, render it. No fetch calls here and
// no app state - app.js owns the state and calls these functions.
// -----------------------------------------------------------------------

const dom = {
  sidebar: document.getElementById("sidebar"),
  sidebarOverlay: document.getElementById("sidebarOverlay"),
  chatHistoryList: document.getElementById("chatHistoryList"),
  chatTitle: document.getElementById("chatTitle"),
  chatWindow: document.getElementById("chatWindow"),
  emptyState: document.getElementById("emptyState"),
  messages: document.getElementById("messages"),
  ocrPanel: document.getElementById("ocrPanel"),
  ocrThumbs: document.getElementById("ocrThumbs"),
  ocrTextBox: document.getElementById("ocrTextBox"),
  userInput: document.getElementById("userInput"),
  sendBtn: document.getElementById("sendBtn"),
  imageModal: document.getElementById("imageModal"),
  modalImage: document.getElementById("modalImage"),
  toastContainer: document.getElementById("toastContainer"),
};

const ui = {
  /** Shows/hides the sidebar drawer on mobile. */
  toggleSidebar(open) {
    dom.sidebar.classList.toggle("open", open);
    dom.sidebarOverlay.classList.toggle("visible", open);
  },

  /** Renders the sidebar chat list. `activeId` highlights the current chat. */
  renderHistory(sessions, activeId, searchTerm = "") {
    const term = searchTerm.trim().toLowerCase();
    const filtered = term
      ? sessions.filter((s) => s.title.toLowerCase().includes(term))
      : sessions;

    dom.chatHistoryList.innerHTML = "";

    if (filtered.length === 0) {
      const empty = document.createElement("li");
      empty.className = "chat-history-empty";
      empty.textContent = term ? "No chats match your search" : "No chats yet";
      dom.chatHistoryList.appendChild(empty);
      return;
    }

    for (const session of filtered) {
      const li = document.createElement("li");
      li.className = "chat-history-item" + (session.id === activeId ? " active" : "");
      li.dataset.id = session.id;

      const titleSpan = document.createElement("span");
      titleSpan.className = "chat-item-title";
      titleSpan.textContent = session.title;

      const deleteBtn = document.createElement("button");
      deleteBtn.className = "delete-chat-btn";
      deleteBtn.setAttribute("aria-label", "Delete chat");
      deleteBtn.textContent = "✕";
      deleteBtn.dataset.deleteId = session.id;

      li.appendChild(titleSpan);
      li.appendChild(deleteBtn);
      dom.chatHistoryList.appendChild(li);
    }
  },

  /** Updates the topbar title. */
  setChatTitle(title) {
    dom.chatTitle.textContent = title || "New chat";
  },

  /** Clears the message stream and shows the empty state. */
  showEmptyState() {
    dom.messages.innerHTML = "";
    dom.emptyState.hidden = false;
  },

  /** Renders a full list of messages (used when switching chats). */
  renderMessages(messages) {
    dom.messages.innerHTML = "";
    if (!messages || messages.length === 0) {
      dom.emptyState.hidden = false;
      return;
    }
    dom.emptyState.hidden = true;
    for (const msg of messages) {
      ui.appendMessage(msg.role, msg.content, msg.created_at);
    }
    ui.scrollToBottom();
  },

  /** Appends a single message bubble to the stream and returns its element. */
  appendMessage(role, content, timestamp) {
    dom.emptyState.hidden = true;

    const row = document.createElement("div");
    row.className = `msg-row ${role}`;

    const avatar = document.createElement("div");
    avatar.className = "msg-avatar";
    avatar.textContent = role === "user" ? "U" : "AI";

    const body = document.createElement("div");
    body.className = "msg-body";

    const meta = document.createElement("div");
    meta.className = "msg-meta";
    const roleLabel = document.createElement("span");
    roleLabel.className = "msg-role";
    roleLabel.textContent = role === "user" ? "You" : "Assistant";
    const time = document.createElement("span");
    time.className = "msg-time";
    time.textContent = ui.formatTime(timestamp);
    meta.appendChild(roleLabel);
    meta.appendChild(time);

    const contentEl = document.createElement("div");
    contentEl.className = "msg-content";
    contentEl.textContent = content;

    body.appendChild(meta);
    body.appendChild(contentEl);
    row.appendChild(avatar);
    row.appendChild(body);
    dom.messages.appendChild(row);
    ui.scrollToBottom();
    return row;
  },

  /** Shows a "typing..." bubble for the assistant and returns its element so it can be replaced later. */
  appendTypingIndicator() {
    const row = ui.appendMessage("assistant", "", null);
    const contentEl = row.querySelector(".msg-content");
    contentEl.innerHTML = `<span class="typing-dots"><span></span><span></span><span></span></span>`;
    return row;
  },

  /** Replaces a typing indicator row's content with the real reply text. */
  resolveTypingIndicator(row, content, timestamp) {
    row.querySelector(".msg-content").textContent = content;
    row.querySelector(".msg-time").textContent = ui.formatTime(timestamp);
    ui.scrollToBottom();
  },

  formatTime(isoString) {
    const date = isoString ? new Date(isoString.replace(" ", "T") + "Z") : new Date();
    if (isNaN(date.getTime())) return "";
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  },

  scrollToBottom() {
    dom.chatWindow.scrollTop = dom.chatWindow.scrollHeight;
  },

  /** Adds one image thumbnail to the OCR panel, in "scanning" state, and returns its element. */
  addScanningThumb(objectUrl) {
    dom.ocrPanel.hidden = false;
    const thumb = document.createElement("div");
    thumb.className = "ocr-thumb scanning";
    const img = document.createElement("img");
    img.src = objectUrl;
    thumb.appendChild(img);
    dom.ocrThumbs.appendChild(thumb);
    return thumb;
  },

  /** Marks a thumbnail as done scanning and wires up the click-to-enlarge modal. */
  finishScanningThumb(thumbEl, fullImageUrl) {
    thumbEl.classList.remove("scanning");
    thumbEl.addEventListener("click", () => ui.openImageModal(fullImageUrl));
  },

  /** Appends one OCR result's extracted text to the text box. */
  appendOcrText(imageName, text) {
    dom.ocrPanel.hidden = false;
    const wrap = document.createElement("div");
    const source = document.createElement("span");
    source.className = "ocr-source";
    source.textContent = imageName;
    wrap.appendChild(source);
    wrap.appendChild(document.createTextNode(text || "(no text found)"));
    dom.ocrTextBox.appendChild(wrap);
  },

  clearOcrPanel() {
    dom.ocrThumbs.innerHTML = "";
    dom.ocrTextBox.innerHTML = "";
    dom.ocrPanel.hidden = true;
  },

  openImageModal(url) {
    dom.modalImage.src = url;
    dom.imageModal.hidden = false;
  },

  closeImageModal() {
    dom.imageModal.hidden = true;
    dom.modalImage.src = "";
  },

  /** Enables/disables the send button (e.g. while waiting for a reply). */
  setSending(isSending) {
    dom.sendBtn.disabled = isSending;
  },

  toast(message, type = "default") {
    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.textContent = message;
    dom.toastContainer.appendChild(el);
    setTimeout(() => el.remove(), 3500);
  },

  /** Auto-grows the message textarea as the user types, up to a max height. */
  autoGrowTextarea(el) {
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  },
};
