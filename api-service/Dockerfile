# ============================================================================
# API Service Dockerfile
# Multi-stage build for production
#
# Build context: the repository root (npm workspaces, one root package-lock.json).
# ============================================================================

# Stage 1: generate the Prisma client (needs the prisma CLI, a dev dependency of commons)
FROM node:24-alpine AS prisma
WORKDIR /app

RUN apk add --no-cache libc6-compat openssl

COPY package.json package-lock.json ./
COPY commons/package.json ./commons/
COPY api-service/package.json ./api-service/
COPY dashboard/package.json ./dashboard/

RUN npm ci --ignore-scripts --workspace=commons && npm cache clean --force

COPY commons/prisma ./commons/prisma
RUN npx prisma generate --schema=./commons/prisma/schema.prisma

# ============================================================================
# Production dependencies (api-service + commons)
# ============================================================================
FROM node:24-alpine AS prod-deps
WORKDIR /app

RUN apk add --no-cache libc6-compat

COPY package.json package-lock.json ./
COPY commons/package.json ./commons/
COPY api-service/package.json ./api-service/
COPY dashboard/package.json ./dashboard/

# Dependencies are hoisted to /app/node_modules. A version conflict can leave a
# few in a workspace's own node_modules, so make sure both directories exist.
RUN npm ci --ignore-scripts --omit=dev --workspace=api-service --workspace=commons && npm cache clean --force && \
    mkdir -p api-service/node_modules commons/node_modules

# ============================================================================
# Final production image
# ============================================================================
FROM node:24-alpine AS runner
WORKDIR /app

LABEL org.opencontainers.image.source="https://github.com/{{GITHUB_ORG}}/{{APP_NAME}}"
LABEL org.opencontainers.image.description="{{APP_TITLE}} API Service"

RUN apk add --no-cache dumb-init openssl

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 appuser

# Production dependencies. node_modules/@{{APP_NAME}}/commons is a symlink to
# ../../commons, which is copied below.
COPY --from=prod-deps --chown=appuser:nodejs /app/node_modules ./node_modules
COPY --from=prod-deps --chown=appuser:nodejs /app/commons/node_modules ./commons/node_modules
COPY --from=prod-deps --chown=appuser:nodejs /app/api-service/node_modules ./api-service/node_modules
# Generated Prisma client (hoisted next to @prisma/client)
COPY --from=prisma --chown=appuser:nodejs /app/node_modules/.prisma ./node_modules/.prisma
COPY --chown=appuser:nodejs commons/ ./commons/
COPY --chown=appuser:nodejs api-service/src ./api-service/src
COPY --chown=appuser:nodejs api-service/package.json ./api-service/
COPY --chown=appuser:nodejs package.json ./

WORKDIR /app/api-service

USER appuser

ENV NODE_ENV=production
ENV API_PORT=3001

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3001/health || exit 1

ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "src/index.js"]
