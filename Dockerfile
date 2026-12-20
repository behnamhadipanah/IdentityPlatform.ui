# One image per app: docker build --build-arg APP=admin-console -t identityplatform-admin-console .
# APP is one of admin-console, account-console, login.
FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG APP=admin-console
RUN npx ng build ${APP} --configuration production && mv dist/${APP}/browser /out

FROM nginx:1.29-alpine
ARG APP=admin-console
ENV APP=${APP} \
    IP_ISSUER=http://localhost:8080/tenants/platform/realms/master \
    IP_CLIENT_ID=${APP} \
    IP_API_BASE_URL="" \
    IP_API_UPSTREAM=http://api:8080 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY --from=build /out /usr/share/nginx/html
COPY docker/default.conf.template /etc/nginx/templates/default.conf.template
COPY docker/40-runtime-config.sh /docker-entrypoint.d/40-runtime-config.sh
RUN chmod +x /docker-entrypoint.d/40-runtime-config.sh && rm -f /usr/share/nginx/html/config.json
EXPOSE 8080
