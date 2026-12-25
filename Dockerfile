FROM nginx:1.30.9-alpine-slim

# Install the Alpine fixes that the base image does not have yet. The daily audit fails on them.
RUN apk upgrade --no-cache

COPY packages/shell/dist/spa /usr/share/nginx/html

EXPOSE 80
