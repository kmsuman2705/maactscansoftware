# syntax=docker/dockerfile:1

# Node 22 is required because better-sqlite3@13 declares "node": ">=22".
# (Its native addon segfaults on Node 20.)

# ---------- Stage 1: Builder ----------
FROM node:22-slim AS builder

# Build tools required to compile better-sqlite3
RUN apt-get update \
    && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies (server deps are production-only and include better-sqlite3)
COPY server/package*.json ./server/
RUN npm ci --prefix server --omit=dev

COPY client/package*.json ./client/
RUN npm ci --prefix client

# Copy source
COPY client ./client
COPY server ./server

# Build the frontend
RUN npm run build --prefix client

# ---------- Stage 2: Runner ----------
FROM node:22-slim AS runner

ENV NODE_ENV=production \
    DB_PATH=/app/data/data.db \
    PORT=5000

WORKDIR /app

# Copy server (including production node_modules) and built frontend
COPY --from=builder /app/server ./server
COPY --from=builder /app/client/dist ./client/dist

# Persistent data directory (mounted as a volume)
RUN mkdir -p /app/data

EXPOSE 5000

CMD ["node", "server/index.js"]
