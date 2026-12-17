# Build the React production bundle.
FROM node:22-alpine AS build
WORKDIR /app/frontend

COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
COPY backend/Gp3/src/main/resources/ballot-themes.json backend/Gp3/src/main/resources/home-decorations.json /app/backend/Gp3/src/main/resources/
RUN npm run build

# Serve the bundle and proxy API requests to the backend.
FROM nginx:1.27-alpine
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html

EXPOSE 80
