# Shortcut web app + background worker in one image (DigitalOcean App Platform, or any Docker host).
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate
WORKDIR /app

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json .npmrc ./
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
COPY packages/core/package.json packages/core/
COPY packages/db/package.json packages/db/
# The mobile app is not part of the server image: skip its (large) dependencies.
RUN pnpm install --frozen-lockfile --filter '!@shortcut/mobile'
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/web apps/web
RUN pnpm --filter @shortcut/web build

FROM base AS run
ENV NODE_ENV=production PORT=8080
COPY --from=build --chown=node:node /app /app
COPY --chown=node:node deploy /app/deploy
RUN chmod +x /app/deploy/*.sh
USER node
EXPOSE 8080
CMD ["/app/deploy/start.sh"]
