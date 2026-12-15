FROM nginx:1.30.9-alpine-slim

COPY packages/shell/dist/spa /usr/share/nginx/html

EXPOSE 80
