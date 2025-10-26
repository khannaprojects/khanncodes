# syntax=docker/dockerfile:1
FROM node:20-alpine AS base

WORKDIR /app

COPY package.json package-lock.json ./
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json
COPY packages ./packages

RUN npm install

COPY . .

EXPOSE 4000

ENV NODE_ENV=development

CMD ["npm", "run", "dev", "--workspace", "server"]
