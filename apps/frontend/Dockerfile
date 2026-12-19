# Frontend Dockerfile for SteamKeyVault
# Build stage
FROM node:24-alpine AS builder

WORKDIR /app

ENV CI=true

# Copy package files
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

# Install pnpm (the version pinned by `packageManager`) and dependencies
RUN npm install -g "$(node -p "require('./package.json').packageManager")" && \
    pnpm install --frozen-lockfile

# Copy source files
COPY . .

# Version info (injected at build time)
ARG COMMIT_HASH=""
ARG DEPLOY_DATE=""

# Build the application (skip type-check in Docker build for reliability)
RUN VITE_COMMIT_HASH=${COMMIT_HASH} VITE_DEPLOY_DATE=${DEPLOY_DATE} pnpm run build-only

# Production stage
FROM nginx:alpine

# Copy built files from builder
COPY --from=builder /app/dist /usr/share/nginx/html

# Pass version info to runtime
ARG COMMIT_HASH=""
ARG DEPLOY_DATE=""
ENV COMMIT_HASH=${COMMIT_HASH}
ENV DEPLOY_DATE=${DEPLOY_DATE}

# Copy nginx configuration
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod +x /usr/local/bin/docker-entrypoint.sh

# Expose port
EXPOSE 80

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
