# 1) Build the web version of the app (hashed file names, so browsers never show an old build)
FROM node:24-alpine AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npx expo export -p web

# 2) Backend production dependencies
FROM node:24-alpine AS deps
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# 3) Runtime: Node runs the TypeScript backend directly, which also serves the web app
FROM node:24-alpine
ENV NODE_ENV=production PORT=8787 DATA_DIR=/data WEB_DIR=/app/frontend/dist
WORKDIR /app/backend
COPY --from=deps /app/backend/node_modules ./node_modules
COPY backend/package.json ./
COPY backend/src ./src
COPY backend/catalog ./catalog
COPY --from=web /app/frontend/dist /app/frontend/dist
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:8787/api/health || exit 1
CMD ["node", "src/server.ts"]
