# syntax=docker/dockerfile:1

FROM node:24-bookworm-slim AS build
WORKDIR /app

COPY api-contract/package.json api-contract/package-lock.json ./api-contract/
COPY backend/package.json backend/package-lock.json ./backend/
COPY frontend/package.json frontend/package-lock.json ./frontend/

RUN npm ci --prefix api-contract \
  && npm ci --prefix backend \
  && npm ci --prefix frontend

COPY api-contract ./api-contract
COPY backend ./backend
COPY frontend ./frontend

RUN npm --prefix api-contract run compile \
  && npm --prefix frontend run api:generate \
  && npm --prefix frontend run build \
  && npm --prefix backend run build \
  && npm --prefix backend prune --omit=dev

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    STATIC_DIR=/app/public

COPY --from=build /app/backend/package.json ./backend/package.json
COPY --from=build /app/backend/node_modules ./backend/node_modules
COPY --from=build /app/backend/dist ./backend/dist
COPY --from=build /app/frontend/dist ./public

USER node
EXPOSE 3000

CMD ["node", "backend/dist/server.js"]
