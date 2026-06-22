# --- build the frontend ---
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# --- runtime: server + built frontend ---
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production \
    CATALOGUE_DIR=/data \
    PORT=8420

COPY package*.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY --from=build /app/dist ./dist

EXPOSE 8420
# The catalogue lives on a read-only volume mounted at /data.
VOLUME ["/data"]
CMD ["node", "server/index.js"]
