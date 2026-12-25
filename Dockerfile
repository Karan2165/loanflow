# LoanFlow Production Dockerfile (Node 24 for built-in node:sqlite)
FROM node:24-slim AS builder
WORKDIR /app

# Install root, server, and client dependencies
COPY package*.json ./
COPY server/package*.json ./server/
COPY client/package*.json ./client/

RUN npm ci && npm --prefix server ci && npm --prefix client ci

# Copy source and compile both server and client
COPY server ./server
COPY client ./client
RUN npm run build

# Prune dev dependencies for lean runtime image
RUN npm --prefix server prune --omit=dev

FROM node:24-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4000
ENV DB_PATH=/data/loan_manager.sqlite
ENV UPLOADS_DIR=/data/uploads
ENV BACKUPS_DIR=/data/backups

# Create persistent volume mount directory
RUN mkdir -p /data/uploads /data/backups

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/server/package.json ./server/package.json
COPY --from=builder /app/server/node_modules ./server/node_modules
COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/client/dist ./client/dist

VOLUME ["/data"]
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/dist/index.js"]
