# One image per app: docker build --build-arg APP=admin-console -t identityplatform-admin-console .
# APP is one of admin-console, account-console, login. The login image fronts the API on the issuer's origin
# (it serves /login/ and proxies the rest), see README.
FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG APP=admin-console
RUN npx ng build ${APP} --configuration production \
 && if [ "$APP" = login ]; then mkdir -p /out && mv dist/login/browser /out/login; else mv dist/${APP}/browser /out; fi

FROM nginx:1.29-alpine
ARG APP=admin-console
ENV APP=${APP} \
    IP_ISSUER=http://localhost:8080/tenants/platform/realms/master \
    IP_CLIENT_ID=${APP} \
    IP_API_BASE_URL="" \
    IP_API_UPSTREAM=http://api:8080 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY --from=build /out /usr/share/nginx/html
COPY docker/default.conf.template docker/login.conf.template /tmp/templates/
COPY docker/40-runtime-config.sh /docker-entrypoint.d/40-runtime-config.sh
# The consoles get config.json and a CSP from the environment at start; the login app needs neither.
RUN mkdir -p /etc/nginx/templates \
 && if [ "$APP" = login ]; then \
      cp /tmp/templates/login.conf.template /etc/nginx/templates/default.conf.template \
      && rm /docker-entrypoint.d/40-runtime-config.sh; \
    else \
      cp /tmp/templates/default.conf.template /etc/nginx/templates/default.conf.template \
      && chmod +x /docker-entrypoint.d/40-runtime-config.sh; \
    fi \
 && rm -rf /tmp/templates /usr/share/nginx/html/config.json
EXPOSE 8080
