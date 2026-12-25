# The build runs on Debian: Solid's compiler has no version for Alpine.
FROM docker.io/library/node:26.14.0-slim AS build
# Node 26 no longer brings corepack, so pnpm is installed by name.
RUN npm install --global pnpm@12.29.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM docker.io/library/node:26.14.0-alpine
# Makes the animations. Built and released by https://github.com/Sheraff/bloodink
ADD --chmod=755 --checksum=sha256:95b378f7fefae0351051b9f0c373775eb8f7fc3293a3ee7d005025f5679720e1 \
	https://github.com/Sheraff/bloodink/releases/download/v0.2.0/bloodink-linux-x86_64 /usr/local/bin/bloodink
ENV NODE_ENV=production
WORKDIR /app
# Animations are made while the site runs, and kept in a volume mounted here.
# It can be emptied: what is missing is made again.
ENV ANIMATIONS=/app/animations
RUN mkdir animations && chown node:node animations
COPY package.json ./
COPY server ./server
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "server/start.ts"]
