# Build from the repository root:  docker build -f apps/backend/Dockerfile -t nutrialert-api .
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/backend/package.json apps/backend/
RUN npm ci --workspace @nutrialert/backend --workspace @nutrialert/shared --include-workspace-root --ignore-scripts
COPY packages/shared packages/shared
COPY apps/backend apps/backend
RUN npm run build -w @nutrialert/shared && npm run build -w @nutrialert/backend

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app /app
WORKDIR /app/apps/backend
EXPOSE 4000
# Apply migrations, then start the API.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
