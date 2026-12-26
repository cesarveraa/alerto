FROM node:24-alpine AS pagina
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY nucleo nucleo
COPY servidor servidor
COPY --from=pagina /app/dist dist
USER node
EXPOSE 3002
HEALTHCHECK --interval=10s --start-period=20s CMD wget -qO- http://127.0.0.1:3002/salud || exit 1
CMD ["node", "servidor/index.ts"]
