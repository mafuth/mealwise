FROM node:24-alpine AS base

WORKDIR /app
RUN npm install --global pnpm@12.9.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

FROM base AS builder
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM base AS production-deps
ENV NODE_ENV=production
RUN pnpm install --prod --frozen-lockfile

FROM node:24-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000

COPY --from=builder --chown=node:node /app/build ./build
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/static/data ./static/data
COPY --from=production-deps --chown=node:node /app/node_modules ./node_modules

USER node
EXPOSE 3000
CMD ["node", "build"]
