FROM node:22-slim

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000

COPY package.json package-lock.json* .npmrc* bun.lock* ./
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi

COPY . .

RUN npm run lint && npx eslint firestore.rules && npm run build && node scripts/verify-repo.mjs --built

EXPOSE 3000

CMD ["npm", "start"]
