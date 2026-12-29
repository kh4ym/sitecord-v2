# Builds the web app, then packs it with the API. Runs on Intel and ARM (Oracle Ampere) servers.
FROM node:24-alpine AS base
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

FROM base AS build
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM base
ENV NODE_ENV=production PORT=4000
RUN npm ci --omit=dev --no-audit --no-fund -w @sitecord/api -w @sitecord/shared && npm cache clean --force
COPY packages/shared packages/shared
COPY apps/api/src/db/migrations apps/api/src/db/migrations
COPY --from=build /app/apps/api/dist/src apps/api/dist/src
COPY --from=build /app/apps/web/dist apps/web/dist
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=4s --start-period=20s CMD wget -qO- http://127.0.0.1:4000/api/health || exit 1
CMD ["node", "--enable-source-maps", "apps/api/dist/src/server.js"]
