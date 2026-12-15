FROM node:20-bookworm-slim

# Ghostscript para compresión de PDFs y Chromium para generación vectorial de PDFs (Puppeteer)
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
    ghostscript \
    chromium \
    fonts-liberation \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

ENV GS_BIN=gs
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

WORKDIR /app

COPY package.json package-lock.json ./
COPY prisma ./prisma

RUN npm ci --no-audit --no-fund || npm install --no-audit --no-fund

COPY . .

RUN mkdir -p /app/storage/tutoriales /app/storage/documentos \
  && npm run build

ENV NODE_ENV=production

EXPOSE 3000

CMD ["sh", "-c", "npx prisma migrate deploy && npm run start"]
