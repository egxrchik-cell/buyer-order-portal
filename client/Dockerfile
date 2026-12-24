FROM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
COPY client/package.json ./client/
RUN npm ci --workspace=shared --workspace=client --include-workspace-root
COPY tsconfig.base.json ./
COPY shared/ ./shared/
COPY client/ ./client/
ARG VITE_API_URL=http://localhost:4000
ENV VITE_API_URL=${VITE_API_URL}
RUN npm run build -w shared && npm run build -w client

FROM nginx:alpine
COPY --from=build /app/client/dist/ /usr/share/nginx/html/
EXPOSE 80
