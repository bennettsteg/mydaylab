# syntax=docker/dockerfile:1

FROM node:24-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# Full source + full node_modules. Used directly (via `target: builder` and a
# command override) to run `prisma migrate deploy` and the background worker,
# and as the base for building the app's standalone production output below.
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
RUN npm run build

# Minimal runtime for the web app: only what Next's standalone output traced as needed.
# Runs as the image's built-in non-root `node` user (uid 1000) rather than root.
FROM base AS runner
ENV NODE_ENV=production
# Next's standalone server.js binds to $HOSTNAME if set, falling back to 0.0.0.0 - and Docker
# sets HOSTNAME to the container id by default, which made it bind only to the container's own
# address rather than all interfaces. Pin it explicitly so 127.0.0.1 (used below and by
# docker-compose.yml's healthcheck) actually reaches the server.
ENV HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /app/public ./public
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node --eval "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "server.js"]
