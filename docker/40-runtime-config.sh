#!/bin/sh
# Writes config.json from environment variables so one image runs in every environment, and works out the
# origins the Content-Security-Policy must allow (the issuer for sign-in; the API when it is on another origin).
set -eu

json_escape() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'; }
origin_of() { printf '%s' "$1" | sed -E 's#^(https?://[^/]+).*#\1#'; }

cat > /usr/share/nginx/html/config.json <<JSON
{
  "issuer": "$(json_escape "$IP_ISSUER")",
  "clientId": "$(json_escape "$IP_CLIENT_ID")",
  "apiBaseUrl": "$(json_escape "$IP_API_BASE_URL")"
}
JSON

connect="'self' $(origin_of "$IP_ISSUER")"
if [ -n "$IP_API_BASE_URL" ]; then
  connect="$connect $(origin_of "$IP_API_BASE_URL")"
fi
# envsubst in the nginx entrypoint (20-envsubst-on-templates.sh) has already run, so fill this one value here.
sed -i "s#__IP_CSP_CONNECT_SRC__#$connect#" /etc/nginx/conf.d/default.conf
