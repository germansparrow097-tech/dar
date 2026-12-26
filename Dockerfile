FROM node:24-bookworm-slim AS ui
WORKDIR /build/mobile
COPY mobile/ ./
ENV CI=1 EXPO_NO_TELEMETRY=1 EXPO_PUBLIC_DAR_EXAMPLES=false
RUN npm ci --no-audit --no-fund && ./node_modules/.bin/expo export --platform web --max-workers 2 --output-dir /web

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production DAR_PUSH_WORKER=off
COPY --chown=node:node package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --chown=node:node server.js listings.js messages.js database.js push.js postgres.sql ./
COPY --chown=node:node --from=ui /web ./dar/assets/pixel8
COPY --chown=node:node --from=ui /web/index.html ./dar/index.html
USER node
EXPOSE 3000
CMD ["node", "server.js"]
