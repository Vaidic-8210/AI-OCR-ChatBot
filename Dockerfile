# ==========================================================================
# AI OCR ChatBot - production Dockerfile
# --------------------------------------------------------------------------
# One image runs the whole app: the Express backend AND the static frontend
# (server.js already serves frontend/ directly - see backend/server.js),
# plus Python + Tesseract for OCR. This is the "optimized single setup"
# mentioned as an option in the requirements: it avoids a second nginx
# container, a reverse proxy, and CORS config that splitting frontend/
# backend into separate containers would otherwise require - with zero
# change to how the app already works.
# ==========================================================================

FROM node:20-bookworm-slim

# ---- System dependencies: Python + Tesseract OCR engine ----
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 \
      python3-pip \
      tesseract-ocr \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# ---- Python OCR dependencies (cached as its own layer) ----
COPY requirements.txt ./requirements.txt
RUN pip3 install --no-cache-dir --break-system-packages -r requirements.txt

# ---- Node dependencies (cached as its own layer) ----
COPY backend/package*.json ./backend/
WORKDIR /app/backend
RUN npm install --omit=dev
WORKDIR /app

# ---- App source ----
COPY backend ./backend
COPY frontend ./frontend
COPY database ./database

# Uploaded images live here - mounted as a volume in docker-compose.yml
RUN mkdir -p /app/backend/uploads

ENV NODE_ENV=production
# Inside this Linux container the Python command is always "python3"
ENV PYTHON_PATH=python3

WORKDIR /app/backend
EXPOSE 5000

CMD ["node", "server.js"]
