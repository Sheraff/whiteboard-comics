# The build runs on Debian: Solid's compiler has no version for Alpine.
FROM docker.io/library/node:26.14.0-slim AS build
# Node 26 no longer brings corepack, so pnpm is installed by name.
RUN npm install --global pnpm@12.29.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# The built server needs nothing but Node, and Hive's check needs Alpine's wget.
FROM docker.io/library/node:26.14.0-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/server/node.js"]
