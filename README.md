# Identity Platform UI

Angular front ends for the [Identity Platform API](https://github.com/behnamhadipanah/IdentityPlatform): an Angular 22
workspace with three independent apps and four shared libraries, as laid out in the project's target architecture.

| App | Port (dev) | Signs in to | What it does |
| --- | --- | --- | --- |
| `admin-console` | 4200 | platform realm, client `admin-console` | Tenants, tenant admins, realms and their settings, users (sessions, authenticator, passkeys), clients, roles, groups, signing keys, webhooks, audit |
| `account-console` | 4201 | any realm, client `account-console` | The signed-in user's own profile and current sign-in |
| `login` | 4202 | — | Placeholder for the themeable sign-in app (see [Status](#status)) |

| Library | Import | Contents |
| --- | --- | --- |
| `projects/libs/shared` | `@ip/shared` | Runtime config (`config.json`), API error messages |
| `projects/libs/auth-client` | `@ip/auth-client` | OIDC authorization code + PKCE via `oidc-client-ts`, route guard, bearer interceptor that only targets the API |
| `projects/libs/api-client` | `@ip/api-client` | Typed client and models for the management API (`/api/v1`) |
| `projects/libs/design-system` | `@ip/design-system` | Design tokens (light/dark), base styles, alert, page header, paginator, status badge |

No secret is ever part of a bundle: the consoles are public clients and use authorization code with PKCE (S256), as the
API requires for every client. Tokens live in `sessionStorage` and are renewed with the refresh token.

## Running locally

1. Start the API (see its README) with the Admin Console client registered. With `dotnet run` that is:

   ```bash
   export Bootstrap__AdminConsoleRedirectUris__0=http://localhost:4200/callback \
          Bootstrap__AdminConsolePostLogoutRedirectUris__0=http://localhost:4200/ \
          Bootstrap__AdminConsoleOrigins__0=http://localhost:4200
   ```

   Use `http://localhost:8080` (not `127.0.0.1`) as `IdentityPlatform__PublicBaseUrl`: passkeys are refused on IP addresses.

2. Install and start an app:

   ```bash
   npm ci
   npm start               # admin-console on http://localhost:4200
   npm run start:account   # account-console on http://localhost:4201
   ```

   The dev server proxies `/api` to `http://localhost:8080` (`proxy.conf.json`), because the management API sends no CORS
   headers. Sign-in itself goes straight to the issuer, whose protocol endpoints allow the client's registered origins.

Each app reads `public/config.json` at start-up:

```json
{ "issuer": "http://localhost:8080/tenants/platform/realms/master", "clientId": "admin-console", "apiBaseUrl": "" }
```

`apiBaseUrl` empty means the API is reached on the app's own origin (dev proxy or the nginx proxy below).

## Tests and builds

```bash
npm test        # libs, admin-console, account-console, login (Vitest)
npm run build   # production builds in dist/<app>/browser
```

## Docker

One nginx image per app. The image writes `config.json` from environment variables at start, so the same image runs in
every environment, sets a strict Content-Security-Policy (`connect-src` covers the issuer and, if separate, the API) and
proxies `/api/` to the API.

```bash
docker build --build-arg APP=admin-console -t identityplatform-admin-console .
docker run -p 4200:8080 \
  -e IP_ISSUER=http://localhost:8080/tenants/platform/realms/master \
  -e IP_API_UPSTREAM=http://host.docker.internal:8080 \
  identityplatform-admin-console
```

| Variable | Default | Meaning |
| --- | --- | --- |
| `IP_ISSUER` | `http://localhost:8080/tenants/platform/realms/master` | Realm issuer to sign in to |
| `IP_CLIENT_ID` | the app name | Public client id in that realm |
| `IP_API_BASE_URL` | empty | API origin when not proxied through this container |
| `IP_API_UPSTREAM` | `http://api:8080` | Where `/api/` is proxied to |

## Status

- **Admin Console**: complete against the current management API, including tenant admins (`/api/v1/me` decides
  which navigation a tenant admin sees).
- **Account Console**: shows the profile from the realm's userinfo endpoint. Changing password, sessions, two-step
  verification and passkeys need account self-service endpoints in the API (next PR there). The API also needs to
  register an `account-console` client.
- **Login**: the API renders sign-in, registration, password reset, two-step and passkey pages itself today. This app
  takes them over once the API exposes a JSON login flow it can drive.
