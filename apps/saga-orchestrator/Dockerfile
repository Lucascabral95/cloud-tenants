FROM node:24-alpine AS build

WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npm install --ignore-scripts
COPY . .
RUN npm run prisma:generate
RUN npm run build
RUN test -f dist/infrastructure/prisma/generated/client/index.js

FROM node:24-alpine

WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
EXPOSE 3004
CMD ["node", "dist/main.js"]
