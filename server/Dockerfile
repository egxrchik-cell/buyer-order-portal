FROM node:26-alpine AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
COPY client/package.json ./client/

FROM manifests AS build
RUN npm ci --workspace=shared --workspace=server --include-workspace-root
COPY tsconfig.base.json ./
COPY shared/ ./shared/
COPY server/ ./server/
RUN npm run build -w shared && npm run build -w server

FROM manifests AS runtime
ENV NODE_ENV=production
RUN npm ci --omit=dev --workspace=shared --workspace=server \
    && mkdir -p /app/server/data && chown node:node /app/server/data
COPY --from=build /app/shared/dist ./shared/dist/
COPY --from=build /app/server/dist ./server/dist/
COPY client/public/materials/invoice-demo.pdf ./client/public/materials/invoice-demo.pdf
USER node
EXPOSE 4000
CMD ["node", "server/dist/index.js"]
