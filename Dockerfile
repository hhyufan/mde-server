# ── Stage 1: Builder ──────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Remove dev dependencies; keep only production ones
RUN npm ci --omit=dev

# ── Stage 2: Production ────────────────────────────────────────────────────────
FROM node:22-bookworm-slim AS production

ENV NODE_ENV=production

WORKDIR /app

# Copy compiled output and production node_modules from builder
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

EXPOSE 3200

CMD ["node", "dist/main"]
