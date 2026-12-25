# ============================================================================
# Discord Bot Service Dockerfile
# Multi-stage build for production
#
# Build context: the repository root (npm workspaces, one root package-lock.json).
# Every stage copies all workspace manifests so `npm ci` can check them against
# the lock file, then installs only the workspaces this image needs.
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
# Production dependencies only (root bot + commons)
# ============================================================================
FROM node:24-alpine AS prod-deps
WORKDIR /app

RUN apk add --no-cache libc6-compat

COPY package.json package-lock.json ./
COPY commons/package.json ./commons/
COPY api-service/package.json ./api-service/
COPY dashboard/package.json ./dashboard/

RUN npm ci --ignore-scripts --omit=dev --workspace=commons --include-workspace-root && npm cache clean --force

# ============================================================================
# Final production image
# ============================================================================
FROM node:24-alpine AS runner
WORKDIR /app

# Add labels
LABEL org.opencontainers.image.source="https://github.com/{{GITHUB_ORG}}/{{APP_NAME}}"
LABEL org.opencontainers.image.description="{{APP_TITLE}} Discord Bot"

# Install runtime dependencies
RUN apk add --no-cache dumb-init openssl

# Add non-root user
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 appuser

# Production dependencies. node_modules/@{{APP_NAME}}/commons is a symlink to
# ../../commons, which is copied below.
COPY --from=prod-deps --chown=appuser:nodejs /app/node_modules ./node_modules
# Generated Prisma client (hoisted next to @prisma/client)
COPY --from=prisma --chown=appuser:nodejs /app/node_modules/.prisma ./node_modules/.prisma
COPY --chown=appuser:nodejs commons/ ./commons/
COPY --chown=appuser:nodejs src/ ./src/
COPY --chown=appuser:nodejs load-env.js package.json ./

USER appuser

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

# Use dumb-init for proper signal handling
ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "src/index.js"]
