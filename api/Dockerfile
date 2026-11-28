FROM node:24-bookworm-slim AS base

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

FROM base AS build

COPY package.json package-lock.json ./
RUN npm ci --include=dev

COPY tsconfig.json prisma.config.ts ./
COPY prisma/schema.prisma ./prisma/schema.prisma
COPY src/ ./src/
RUN npm run build && npm prune --omit=dev

FROM base AS runtime

ENV NODE_ENV=production \
    PORT=10000

COPY --from=build /app/package.json ./package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

USER node
EXPOSE 10000
CMD ["node", "dist/server.js"]
