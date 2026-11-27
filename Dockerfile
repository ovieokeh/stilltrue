# Production image for Coolify (or any Docker host).
# Builds Next.js in standalone mode and runs the minimal server on port 3000.

FROM node:22-slim AS deps
WORKDIR /app
# better-sqlite3 downloads a prebuilt binary; these let it compile instead if the download fails.
# Build stage only: none of this reaches the final image.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-slim AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    STILLTRUE_DATA_DIR=/app/data
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --chown=node:node scripts/healthcheck.js ./healthcheck.js
# The database (accounts, maps, history) lives here. Mount a volume on it (Coolify: Persistent Storage) so it survives redeploys.
RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 3000
CMD ["node", "server.js"]
