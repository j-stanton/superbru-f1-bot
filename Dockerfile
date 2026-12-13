# Dashboard, API and import scripts in one image. Run it with compose.yaml.

FROM node:24-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
# compose.yaml publishes the port to this machine only
ENV BIND_HOST=0.0.0.0
# --chown: files that are private on your machine must still be readable as "node"
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY --chown=node:node index.js ./
COPY --chown=node:node src ./src
COPY --chown=node:node scripts ./scripts
COPY --chown=node:node --from=frontend /app/frontend/dist ./frontend/dist
USER node
EXPOSE 3001
CMD ["node", "src/server.js"]
