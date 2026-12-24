# Antes hay que compilar en la raíz: npm run build:servidor
FROM node:22-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && rm -rf node_modules/@anthropic-ai/claude-agent-sdk-linux-*-musl && npm cache clean --force
COPY dist/index.js ./index.js
ENV NODE_ENV=production DIRECCION=0.0.0.0
USER node
CMD ["node", "index.js"]
