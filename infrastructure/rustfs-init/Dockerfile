FROM node:22-bookworm-slim
WORKDIR /app
COPY packages/auth/package.json ./packages/auth/package.json
COPY packages/auth/index.js packages/auth/index.d.ts ./packages/auth/
COPY image-api/package.json ./service/package.json
COPY image-api/package-lock.json ./service/package-lock.json
WORKDIR /app/service
RUN npm ci --omit=dev
COPY infrastructure/rustfs-init/create-bucket.mjs ./create-bucket.mjs
CMD ["node", "/app/service/create-bucket.mjs"]
