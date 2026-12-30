# syntax=docker/dockerfile:1

# One application image for everything: the web app (the default command), and, with a command
# override in docker-compose.yml, the worker, `prisma migrate deploy` and the account CLI. The
# shared CI pipeline builds, scans and publishes only the final stage, so it has to hold them all.

FROM node:24-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
RUN npm run build

# What the worker, the migrations and the CLI need at runtime: no test, lint or build tools.
FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Runs as the image's built-in non-root `node` user (uid 1000) rather than root, and writes
# nothing to its own filesystem (compose mounts it read-only).
FROM base AS runner
# Pick up Alpine security fixes published since the base image was built (the Trivy scan fails the
# build on HIGH/CRITICAL, and the base tag lags the Alpine repositories). Runs as root, before
# `USER node` below; --no-cache leaves no package index in the image.
RUN apk upgrade --no-cache
ENV NODE_ENV=production
# Next's standalone server.js binds to $HOSTNAME if set, falling back to 0.0.0.0 - and Docker
# sets HOSTNAME to the container id by default, which made it bind only to the container's own
# address rather than all interfaces. Pin it explicitly so 127.0.0.1 (used below and by
# docker-compose.yml's healthcheck) actually reaches the server.
ENV HOSTNAME=0.0.0.0
# Don't let the Prisma CLI or tsx try to write caches or look for updates.
ENV CHECKPOINT_DISABLE=1
ENV TSX_DISABLE_CACHE=1
# All production dependencies first; Next's traced standalone output is then laid over them.
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
# Source run directly by tsx (worker, CLI, with the generated Prisma client) and by Prisma
# (migrations). Root-owned: the app has no reason to change it.
COPY --from=builder /app/src ./src
COPY --from=builder /app/worker ./worker
COPY --from=builder /app/cli ./cli
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts /app/tsconfig.json ./
# Nothing at runtime installs packages: every command runs `node` or a local binary. The base
# image's package managers would only add their own vulnerabilities to the image.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-* \
  /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node --eval "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "server.js"]
