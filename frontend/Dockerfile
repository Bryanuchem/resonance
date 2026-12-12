FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html standalone.html tsconfig.json vite.config.ts ./
COPY src ./src
COPY public ./public

CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
