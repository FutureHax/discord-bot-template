# ============================================================================
# Dashboard Dockerfile (Next.js)
# Multi-stage build for production
#
# Build context: the repository root (npm workspaces, one root package-lock.json).
# ============================================================================

# Stage 1: Dependencies
FROM node:24-alpine AS deps
WORKDIR /app

RUN apk add --no-cache libc6-compat

COPY package.json package-lock.json ./
COPY commons/package.json ./commons/
COPY api-service/package.json ./api-service/
COPY dashboard/package.json ./dashboard/

# Dependencies are hoisted to /app/node_modules. A version conflict can leave a
# few in dashboard/node_modules, so make sure that directory exists.
RUN npm ci --ignore-scripts --workspace=dashboard && npm cache clean --force && \
    mkdir -p dashboard/node_modules

# ============================================================================
# Stage 2: Build
# ============================================================================
FROM node:24-alpine AS builder
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY dashboard/ ./dashboard/
COPY --from=deps /app/dashboard/node_modules ./dashboard/node_modules

# Set build-time environment variables
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production

RUN npm run build --workspace=dashboard

# ============================================================================
# Stage 3: Production
# ============================================================================
FROM node:24-alpine AS runner
WORKDIR /app

LABEL org.opencontainers.image.source="https://github.com/{{GITHUB_ORG}}/{{APP_NAME}}"
LABEL org.opencontainers.image.description="{{APP_TITLE}} Dashboard"

RUN apk add --no-cache dumb-init

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Copy standalone build. next.config.mjs sets outputFileTracingRoot to the
# repository root, so the standalone tree is laid out like the repository:
# node_modules/ at the top and the app, with server.js, under dashboard/.
COPY --from=builder --chown=nextjs:nodejs /app/dashboard/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/dashboard/.next/static ./dashboard/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/dashboard/public ./dashboard/public

USER nextjs

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3002
ENV HOSTNAME="0.0.0.0"

EXPOSE 3002

HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3002/ || exit 1

ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "dashboard/server.js"]
