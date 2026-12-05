FROM node:24-trixie-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM node:24-trixie-slim
# ffmpeg: video previews and dates. libheif: iPhone HEIC photos.
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg libheif-examples libheif-plugin-libde265 \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production \
    NODE_NO_WARNINGS=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    PHOTOS_DIR=/photos \
    DATA_DIR=/data
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
EXPOSE 3000
VOLUME ["/photos", "/data"]
CMD ["node", "server.js"]
