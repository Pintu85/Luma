# Facebook Page integration — Meta setup guide

This guide covers the manual Meta Developer Dashboard steps that code cannot do.
The API code for Facebook Login, Page selection, publishing, scheduling and token storage is already in this repository.

The Facebook Page flow is separate from the Instagram flow:

- Instagram uses `GET /api/meta/connect` → `GET /api/meta/callback`.
- Facebook Pages use `GET /api/social/facebook/connect` → `GET /api/social/facebook/callback`.
- They use different tokens. Never reuse an Instagram token for Page publishing.

## 1. Environment variables (backend `.env` or server environment)

| Variable | Required | What it is |
| --- | --- | --- |
| `META_APP_ID` | Yes | Meta App ID (App settings → Basic). |
| `META_APP_SECRET` | Yes | Meta App Secret. Keep it on the server only. |
| `META_GRAPH_API_VERSION` | Recommended | Graph API version, for example `v26.0`. Change it in one place when Meta retires a version. |
| `META_REDIRECT_URI` | For Instagram | Existing Instagram OAuth callback URL, for example `https://api.example.com/api/meta/callback`. |
| `FACEBOOK_REDIRECT_URI` | Recommended | Facebook OAuth callback URL, for example `https://api.example.com/api/social/facebook/callback`. If empty, the API builds it from the incoming request (`{scheme}://{host}/api/social/facebook/callback`). |
| `SOCIAL_TOKEN_ENCRYPTION_KEY` | Recommended | 32-byte key (base64) or strong passphrase used to encrypt Page tokens at rest (AES-256-GCM). If empty, a key is derived from `Jwt:Key` and a warning is logged. Set a dedicated key in production. Changing this key makes stored Page tokens unreadable until users reconnect. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_BASE_URL` | For media publishing | Cloudflare R2. Uploaded images/reels and generated images are stored here so Meta can fetch them from a public HTTPS URL. |

Meta App Secret, access tokens and the encryption key must never be committed to git or returned to the browser.

## 2. Enable Facebook Login in the Meta Developer App

1. Open <https://developers.facebook.com/apps> and select (or create) the app.
2. Add the **Facebook Login** product (not only "Facebook Login for Business").
3. In **Facebook Login → Settings**, enable:
   - Client OAuth Login: ON
   - Web OAuth Login: ON
   - Login with the JavaScript SDK: optional (the backend does the redirect flow, so it is not required)
   - Enforce HTTPS: ON in production
4. Under **Valid OAuth Redirect URIs**, add the exact callback URL shown in the next section.
5. In **App settings → Basic**, confirm the App ID, App Secret and App Domains (`example.com`).

## 3. Configure the OAuth redirect URI

Add this exact URI (scheme, host, path and trailing slash must match):

```
https://<your-api-host>/api/social/facebook/callback
```

For local development:

```
http://localhost:5066/api/social/facebook/callback
```

- Set `FACEBOOK_REDIRECT_URI` to the same value if you configure it explicitly. When it is empty, the API derives the URL from the request, so the host you open the frontend from must reach the API on the same host name listed in Meta.
- Keep the existing Instagram redirect URI (`/api/meta/callback`) as well if Instagram is in use.
- HTTPS is required by Meta for production domains.

## 4. Required Facebook Pages permissions

The backend requests these scopes in the Facebook Login dialog:

| Permission | Why it is needed |
| --- | --- |
| `pages_show_list` | List the Facebook Pages the user can manage (`GET /me/accounts`). |
| `pages_manage_posts` | Create text, photo, video and Reel posts on a Page (`/feed`, `/photos`, `/videos`, `/video_reels`). |
| `pages_read_engagement` | Read Page content and engagement data allowed by Meta for the connected Page. |

Notes:

- `pages_manage_posts` and `pages_read_engagement` require a Page access token, which the backend gets from `/me/accounts` after the user selects the Page.
- If Meta asks for Advanced Access for external users, request it for each of these permissions (see section 7).
- After changing scopes in code, users must reconnect the Page.

## 5. Valid OAuth domains and domain settings

1. In **App settings → Basic**, set **App Domains** (for example `example.com` for the frontend and API hosts).
2. In **Facebook Login → Settings**, add the domain used in the redirect URI to **Allowed Domains for the JavaScript SDK** if you use it.
3. In **App settings → Advanced**, enable **Require App Secret** where available and keep the API server as the only place that uses it.

## 6. Test with app administrators, developers and testers

While the app is in Development mode, only users with a role on the app can authorize it:

1. Open **App roles → Roles** and add test users as **Administrator**, **Developer** or **Tester**.
2. The tester must be able to manage at least one Facebook Page (Page admin).
3. In the app, sign in, open **Social Accounts**, click **Connect Facebook Page**, approve the permissions and select a Page.
4. Check the Page list: if it is empty, the user does not admin any Page or did not grant `pages_show_list`.
5. Publish a text post, an image post, a multiple-image post, a video and a Reel from the creators. Check the Page and the **Social Media Calendar → Facebook Page posts** list.
6. Schedule a post, wait for the background worker (it checks every 20 seconds), then confirm the status changes to `published` or shows an error.
7. Disconnect the Page in Social Accounts. The stored token is deleted.

If the app is in Live mode, external users still need Advanced Access for the permissions in section 7.

## 7. App Review and Advanced Access for external customers

Development mode and Standard Access only work for people with a role on the app. For real customers:

1. Complete **App settings → Basic** (privacy policy URL, terms, app icon, category).
2. In **App Review → Permissions and Features**, request **Advanced Access** for:
   - `pages_show_list`
   - `pages_manage_posts`
   - `pages_read_engagement`
3. For each permission, provide:
   - A written description of how Luma uses it (connect a seller's Page, publish content the seller created, show Page content).
   - A screencast showing the full flow: connect → approve → select Page → publish → schedule.
   - Test credentials (a test business and Facebook test user) if Meta asks.
4. Request **Business Verification** if Meta requires it for your app type.
5. Switch the app to **Live** mode after approval.
6. Submit the app for review only when the production redirect URI, privacy policy and tests are ready.

## 8. Production credentials and configuration

1. Use the production Meta app (or a separate app) for production. Do not use development credentials.
2. Set production values on the server: `META_APP_ID`, `META_APP_SECRET`, `META_GRAPH_API_VERSION`, `FACEBOOK_REDIRECT_URI`, `SOCIAL_TOKEN_ENCRYPTION_KEY`, `R2_*`, and `Cors:AllowedOrigins` / `Meta:FrontendUrl`.
3. Serve the API and frontend over HTTPS. Keep `.env` out of git (the backend `.gitignore` ignores it).
4. Back up the token encryption key in your secret manager. If it is lost, Page tokens must be reconnected.
5. Monitor backend logs for `Facebook callback failed`, `Facebook publish call failed` and token errors. Logs do not contain tokens or secrets.
6. Rate limits: Meta may return error codes 4, 17, 32 or 613. The API shows a clear "wait and try again" message and does not retry immediately.

## 9. What cannot be done in code

These steps must be done by a person in the Meta Developer Dashboard:

- Add the Facebook Login product and configure the redirect URI.
- Add app roles for testers.
- Request Advanced Access / App Review and Business Verification.
- Switch the app to Live mode.
- Create the Meta app and copy the App ID / App Secret.
- Approve the permissions as the Page admin.

## 10. API endpoints added

| Method | Route | Auth | What it does |
| --- | --- | --- | --- |
| GET | `/api/social/facebook/connect?businessId=` | Bearer | Returns the Facebook Login URL and stores a one-time OAuth state (CSRF protection, 10 minutes). |
| GET | `/api/social/facebook/callback` | Anonymous + state | Validates state, exchanges the code, loads manageable Pages, redirects to `/social-accounts?facebook=select&session=...`. |
| GET | `/api/social/facebook/pages?session=` | Bearer | Lists the Pages from the login session (no tokens). |
| POST | `/api/social/facebook/connect-page` | Bearer | Encrypts and saves the selected Page token for the business. |
| GET | `/api/social/facebook/accounts?businessId=` | Bearer | Lists connected Pages for the business (no tokens). |
| DELETE | `/api/social/facebook/accounts/{id}` | Bearer | Disconnects a Page and deletes its token. |
| POST | `/api/social/facebook/publish` | Bearer | Publishes text, image, multi_image, video or reel to one or more Pages. Supports idempotency keys. |
| POST | `/api/social/facebook/schedule` | Bearer | Schedules a post or Reel for one or more Pages. |
| GET | `/api/social/facebook/posts?businessId=` | Bearer | Lists Facebook schedules and publishing logs for the business. |
| GET | `/api/social/facebook/publishing-status/{id}` | Bearer | Returns status, Meta post ID and error details for a schedule or publish log. |
| PUT | `/api/social/facebook/schedules/{id}` | Bearer | Edits a scheduled or failed post before publishing. |
| DELETE | `/api/social/facebook/schedules/{id}` | Bearer | Cancels a scheduled or failed post. |
| POST | `/api/social/facebook/schedules/{id}/retry` | Bearer | Re-queues a failed post for the background worker. |

## 11. Tests that need a real Meta test account

The code paths that call Meta (`/oauth/access_token`, `me/accounts`, `/feed`, `/photos`, `/videos`, `/video_reels`, `rupload.facebook.com`) cannot be verified without valid Meta credentials and a Page the tester manages. They were tested for validation, tenant isolation, token encryption, build and API contract only. See the testing notes in the final delivery message.
