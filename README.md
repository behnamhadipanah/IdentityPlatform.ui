# Identity Platform UI

Angular front ends for the [Identity Platform API](https://github.com/behnamhadipanah/IdentityPlatform): an Angular 22
workspace with three independent apps and four shared libraries, as laid out in the project's target architecture.

| App | Port (dev) | Signs in to | What it does |
| --- | --- | --- | --- |
| `admin-console` | 4200 | platform realm, client `admin-console` | Tenants, tenant admins, realms and their settings, users (sessions, authenticator, passkeys, direct and effective roles), OpenID Connect and SAML clients (client roles, authorization services: resources, policies, permissions, evaluate), realm roles (composites, group assignment), groups, identity providers (OpenID Connect brokering, user links), signing keys, webhooks, audit |
| `account-console` | 4201 | any realm, client `account-console` (audience `account`) | Personal info, password, two-step verification (authenticator app), passkeys, linked accounts, devices/sessions |
| `login` | served by the API at `/login/` | — | Sign-in (with identity provider buttons and account linking), two-step verification (code, set-up with QR, passkeys), sign-up, forgot and reset password, and the SAML POST back to service providers |

| Library | Import | Contents |
| --- | --- | --- |
| `projects/libs/shared` | `@ip/shared` | Runtime config (`config.json`), API error messages, step-up detection, `Action` (busy/error/success state) |
| `projects/libs/auth-client` | `@ip/auth-client` | OIDC authorization code + PKCE via `oidc-client-ts`, route guard, bearer interceptor that only targets the management and account APIs |
| `projects/libs/api-client` | `@ip/api-client` | Typed clients for the management API (`/api/v1`) and the realm account API (`{issuer}/account`) |
| `projects/libs/design-system` | `@ip/design-system` | Design tokens (light/dark), base styles, app shell (side navigation, drawer on phones), icons, brand mark, alert, page header, paginator, status badge |

No secret is ever part of a bundle: the consoles are public clients and use authorization code with PKCE (S256), as the
API requires for every client. Tokens live in `sessionStorage` and are renewed with the refresh token.

## Running locally

1. Start the API (see its README) with the console clients registered. Its `docker-compose.yml` already does this; with
   `dotnet run` set:

   ```bash
   export Bootstrap__AdminConsoleRedirectUris__0=http://localhost:4200/callback \
          Bootstrap__AdminConsolePostLogoutRedirectUris__0=http://localhost:4200/ \
          Bootstrap__AdminConsoleOrigins__0=http://localhost:4200 \
          Bootstrap__AccountConsoleRedirectUris__0=http://localhost:4201/callback \
          Bootstrap__AccountConsolePostLogoutRedirectUris__0=http://localhost:4201/ \
          Bootstrap__AccountConsoleOrigins__0=http://localhost:4201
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

## Login app

The login app must run on the issuer's own origin: the SSO and antiforgery cookies and passkeys only work there. It
has no `config.json`. The API sends browsers to `/login/?tenant=…&realm=…&<OAuth query>` (or `/login/register`,
`/login/forgot-password`, `/login/reset-password`), and the app drives the same endpoints in JSON mode
(`X-IdentityPlatform-Login: json`). It is built with base href `/login/`.

Locally, let the API serve the build:

```bash
npx ng build login --watch        # dist/login/browser
# in the API:
export LoginUi__Path=/login LoginUi__RootPath=../IdentityPlatform.ui/dist/login/browser
```

In Docker, the `login` image is the issuer's front door. It serves `/login/` and proxies everything else to
`IP_API_UPSTREAM`, so point `IdentityPlatform__PublicBaseUrl` at this container and set `LoginUi__Path=/login` on the
API (without `RootPath`).

## Languages

Every page is in English and Persian (`fa`, right to left, Solar Hijri dates). The start language is the one the
application asks for (`ui_locales`, which the consoles send at sign-in), then the user's last choice, then the browser's.
People switch at the foot of the navigation, or at the top of the login page.

English text is the key. In a template write `{{ 'Save' | t }}`, in code `t('Delete {name}?', { name })`; use `msg('…')` for
labels in constants and `// i18n: '…'` for values that only exist at run time. Add the Persian text to `src/fa.ts` of the app
(or of `@ip/shared` for the libraries). `npm run i18n`, part of `npm test`, fails on text without a translation. Show dates
with `| when`. Messages from the API arrive translated, because every request carries `Accept-Language`.

## Tests and builds

```bash
npm test        # translations, then libs, admin-console, account-console, login (Vitest)
npm run build   # production builds in dist/<app>/browser
```

## Docker

One nginx image per app (the `login` image is described above). A console image writes `config.json` from environment variables at start, so the same image runs in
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
- **Account Console**: uses the realm's account API (`{issuer}/account`, IdentityPlatform PR #9). Authenticator and
  passkey changes need a sign-in from the last 5 minutes; when the API asks for one, the page offers "Sign in again"
  (`prompt=login`) and comes back to the same place. Passkeys are added during sign-in, because WebAuthn only accepts
  the platform's own origin. For a realm other than the platform realm, register a public client `account-console`
  with audience `account` in that realm and point `config.json`'s `issuer` at it.
- **Login**: replaces the API's built-in pages (IdentityPlatform PR #10). See [Login app](#login-app).
