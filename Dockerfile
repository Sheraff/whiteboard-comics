# The build runs on Debian: Solid's compiler has no version for Alpine.
FROM docker.io/library/node:26.14.0-slim AS build
# Node 26 no longer brings corepack, so pnpm is installed by name.
RUN npm install --global pnpm@12.29.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# The only package used while running draws the frames of the animations.
FROM docker.io/library/node:26.14.0-alpine AS packages
RUN npm install --global pnpm@12.29.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --prod

FROM docker.io/library/node:26.14.0-alpine
RUN apk add --no-cache ffmpeg
ENV NODE_ENV=production
WORKDIR /app
# Animations are made while the site runs, and kept in a volume mounted here.
# It can be emptied: what is missing is made again.
ENV ANIMATIONS=/app/animations
RUN mkdir animations && chown node:node animations
COPY package.json ./
COPY --from=packages /app/node_modules ./node_modules
COPY server ./server
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "server/start.ts"]
