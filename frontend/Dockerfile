# syntax=docker/dockerfile:1
# docker build --build-arg BACKEND_URL=http://gateway:8080 -t partnr-web frontend
# Build from frontend/ (the context). BACKEND_URL is the gateway's address as the container sees it (not localhost):
# Next writes the /api rewrite into the build, so it has to be known here, and the server reads it again at run time.

FROM node:22.14.0-slim AS base
# Corepack cannot run pnpm 12, so it is installed directly (same version as packageManager in package.json).
RUN npm install -g pnpm@12.14.0
WORKDIR /app

# The dependency list first: the install layer is reused until package.json or the lockfile changes.
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

FROM deps AS build
ARG BACKEND_URL=http://gateway:8080
ENV BACKEND_URL=$BACKEND_URL \
    BUILD_STANDALONE=1 \
    NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN pnpm build

# Only what `next build` traced as needed: no node_modules install, no sources, no build tools.
FROM node:22.14.0-slim AS final
ARG BACKEND_URL=http://gateway:8080
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    BACKEND_URL=$BACKEND_URL \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public

# Not root: the `node` user comes with the image.
USER node
EXPOSE 3000
CMD ["node", "server.js"]
