# The remote's static files (remoteEntry.js and its chunks), served by nginx. No build arguments:
# the API's address and the token come from the shell at run time (ShellContext).
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Runs as an unprivileged user on 8080; the deploy keeps the root filesystem read-only.
FROM nginxinc/nginx-unprivileged:1.29-alpine
LABEL app=serverscripts-front
LABEL project=serverscripts
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
