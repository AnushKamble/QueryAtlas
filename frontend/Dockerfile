FROM node:22-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ARG VITE_USE_REAL_API=true
ARG VITE_API_BASE_URL=/api/v1
ENV VITE_USE_REAL_API=$VITE_USE_REAL_API
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL

RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["sh", "-c", "sed -e \"s|listen 80;|listen ${PORT:-80};|g\" -e \"s|http://backend:8000|${API_UPSTREAM:-http://backend:8000}|g\" /etc/nginx/conf.d/default.conf.template > /etc/nginx/conf.d/default.conf && exec nginx -g 'daemon off;'"]
