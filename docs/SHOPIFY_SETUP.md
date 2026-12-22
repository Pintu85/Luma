# Shopify integration — setup and operations guide

This guide covers the Shopify Partner / Developer Dashboard steps and server configuration for the Luma Shopify integration. The backend code for OAuth, token refresh, GraphQL Admin API sync, webhooks, mutations, analytics and AI is already in this repository.

The integration uses:

- **OAuth authorization code grant** for a standalone app (Luma is outside the Shopify admin).
- **Expiring offline access tokens** (`expiring=1`). Luma stores the refresh token encrypted and refreshes the access token before it expires.
- **Shopify GraphQL Admin API version `2026-10`**, set with `SHOPIFY_API_VERSION`. No deprecated REST Admin API calls are used.
- **Webhooks** registered with `webhookSubscriptionCreate` / `webhookSubscriptionUpdate`.

## 1. Environment variables

Set these on the API server (for example in `backend/Luma.Api/.env` or the server environment). Never put customer store tokens in environment variables. Store tokens are saved encrypted in SQL Server per business.

| Variable | Required | What it is |
| --- | --- | --- |
| `SHOPIFY_CLIENT_ID` | Yes | Shopify app Client ID (Developer Dashboard → Settings → Credentials). |
| `SHOPIFY_CLIENT_SECRET` | Yes | Shopify app Client secret. Keep it on the server only. |
| `SHOPIFY_REDIRECT_URI` | Yes in production | OAuth callback URL, for example `https://api.example.com/api/integrations/shopify/callback`. When empty, the API builds it from the incoming request (`{scheme}://{host}/api/integrations/shopify/callback`). |
| `SHOPIFY_API_VERSION` | Recommended | GraphQL Admin API version. Default `2026-10`. |
| `SHOPIFY_FRONTEND_URL` | Recommended | Frontend base URL used after OAuth, for example `https://app.example.com`. Defaults to `http://127.0.0.1:5173`. |
| `SHOPIFY_WEBHOOK_CALLBACK_URI` | Optional | Public HTTPS webhook URL, for example `https://api.example.com/api/webhooks/shopify`. When empty, it is built from `SHOPIFY_REDIRECT_URI` as `{origin}/api/webhooks/shopify`. |
| `SOCIAL_TOKEN_ENCRYPTION_KEY` | Recommended | Token encryption key (reused from the Meta integration). When empty, a key is derived from `Jwt:Key` and a warning is logged. Changing the key makes stored Shopify tokens unreadable until each store reconnects. |

The same values are read from the `Shopify` section in `appsettings.json` (`ClientId`, `ClientSecret`, `RedirectUri`, `ApiVersion`, `FrontendUrl`, `WebhookCallbackUri`). Environment variables override the JSON values. Do not commit secrets.

## 2. Create the Shopify app in the Developer Dashboard

Shopify now manages apps in the **Dev Dashboard** (<https://dev.shopify.com/dashboard>) for new apps. Partner Dashboard app creation is being replaced by the Dev Dashboard.

1. Sign in to the Dev Dashboard and create an app.
2. Open the app → **Settings / Credentials**.
3. Copy the **Client ID** and **Client secret** into the server environment variables.
4. Under **Allowed redirect URLs** (`redirect_urls`), add exactly:
   - Production: `https://<your-api-host>/api/integrations/shopify/callback`
   - Local development: `http://localhost:5066/api/integrations/shopify/callback`
   The value must match `SHOPIFY_REDIRECT_URI` (scheme, host, port, path). Shopify requires HTTPS for non-localhost hosts.
5. Configure the app URL and the scopes below (in the app configuration / TOML or dashboard settings). The server requests scopes in the OAuth URL, so the app configuration must also list them.

## 3. Scopes

Luma requests these scopes during OAuth:

| Scope | Why it is needed |
| --- | --- |
| `read_products`, `write_products` | Read products and variants; create and update products when the user saves. |
| `read_orders`, `write_orders` | Read orders, refunds and fulfillments; cancel, refund and fulfill orders. |
| `read_customers` | Read customers for the Customers page. Customer fields depend on protected customer data access. |
| `read_inventory`, `write_inventory` | Read stock levels and adjust available inventory. |
| `read_locations` | Show inventory levels per location. |
| `read_fulfillments`, `write_fulfillments` | Read fulfillment orders and create fulfillments. |

If a store does not grant a scope, the Shopify Settings page shows the missing scopes. The user must reconnect the store to grant them.

## 4. Install the app on a development store

Use a Shopify development store to test safely.

1. In the Dev Dashboard, create or open a development store and install the app on it (or use the install link / `shopify app dev` if you use the Shopify CLI).
2. Make sure the API server is running and `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`, `SHOPIFY_REDIRECT_URI` and `SHOPIFY_API_VERSION` are set.
3. Sign in to Luma with the API and use **Real data** mode.
4. Select the business, then open **Settings → Integrations → Shopify** or **Shopify → Shopify Settings**.
5. Enter the store domain, for example `your-test-store.myshopify.com`, and click **Connect Shopify**.
6. Approve the scopes on Shopify. Shopify redirects back to `/api/integrations/shopify/callback`.
7. The API verifies the OAuth HMAC and one-time state, exchanges the code for an expiring offline token, registers webhooks and queues the first sync. The browser returns to `/shopify/settings?shopify=connected&businessId=...`.

For local development, webhook registration needs a public HTTPS callback. Use a tunnel (for example Cloudflare Tunnel or ngrok) and set `SHOPIFY_WEBHOOK_CALLBACK_URI` to its `/api/webhooks/shopify` URL. Without a public HTTPS URL, webhooks show as not registered and you can still use manual sync.

## 5. Webhooks

The API registers these webhook topics after OAuth:

- `PRODUCTS_CREATE`, `PRODUCTS_UPDATE`, `PRODUCTS_DELETE`
- `ORDERS_CREATE`, `ORDERS_UPDATED`, `ORDERS_CANCELLED`
- `REFUNDS_CREATE`
- `INVENTORY_LEVELS_UPDATE`
- `FULFILLMENTS_CREATE`
- `CUSTOMERS_CREATE`, `CUSTOMERS_UPDATE`
- `APP_UNINSTALLED`

Webhook handling:

- `POST /api/webhooks/shopify` verifies the `X-Shopify-Hmac-Sha256` header against the raw request body with the Client secret.
- Each webhook is stored by `X-Shopify-Webhook-Id` (deduplicated) with topic, shop domain, resource ID and status, then processed by the background worker.
- Payloads are not stored; only the resource ID is extracted and the resource is re-fetched from Shopify.
- `APP_UNINSTALLED` is handled immediately: tokens are cleared and the store status becomes `uninstalled`. The row is kept so the store can reconnect and reuse synced data.
- Webhook processing results are logged in `ShopifyWebhookEvent` and the sync log.

Manual webhook configuration is not required when registration succeeds. If the callback URI changes later, reconnect the store so subscriptions are updated.

## 6. Sync testing

1. Open **Shopify → Shopify Settings**.
2. Click **Full sync**. The job is queued in `ShopifySyncJob` and picked up by the background worker.
3. Wait for the job to complete and check the job counters and **Recent activity** log.
4. Open **Products**, **Orders**, **Customers**, **Inventory** and **Sales Analytics** and confirm the synced data.
5. Change something in Shopify admin (for example, edit a product or create an order) and confirm the change appears after the webhook is processed or after an incremental sync (the worker also runs an incremental reconciliation for connected stores whose last sync is older than 30 minutes).
6. Test an inventory update in **Inventory**, a product edit in **Products**, and order actions (fulfill, refund, cancel) in **Orders**. Each action calls Shopify and confirms the result before showing success.

## 7. Protected customer data

Shopify requires approval for protected customer data before apps can read customer names, emails, phone numbers and addresses for real stores.

1. In the Dev Dashboard / Partner Dashboard, open the app → **API access / Protected customer data**.
2. Request access for the customer data fields Luma reads (name, email, phone) and complete the required data protection questionnaire and privacy policy details.
3. Until access is approved, Shopify may return redacted or null customer fields. Luma shows a note on the Customers page and does not invent values.
4. AI prompts never include customer names, emails, phone numbers or addresses. Only aggregate metrics and product/order figures are sent.

Customer data is stored per business in SQL Server and deleted when the store is disconnected.

## 8. Production deployment

1. Use production Shopify app credentials and HTTPS URLs for `SHOPIFY_REDIRECT_URI`, `SHOPIFY_WEBHOOK_CALLBACK_URI` and `SHOPIFY_FRONTEND_URL`.
2. Set a dedicated `SOCIAL_TOKEN_ENCRYPTION_KEY` and back it up in a secret manager. Losing it requires every store to reconnect.
3. Keep the Client secret and encryption key out of git and logs.
4. Run the EF Core migration `AddShopifyIntegration` against the production database (`dotnet ef database update` or your deployment pipeline).
5. Make sure `Cors:AllowedOrigins` contains the production frontend origin.
6. Confirm the background worker is running (`ShopifyBackgroundService` is registered as a hosted service). It processes sync jobs, queued webhooks and incremental reconciliation.
7. Monitor API logs for Shopify warnings and errors. Logs do not contain tokens or secrets.
8. Confirm the GraphQL Admin API version (`2026-10`) is still supported before each Shopify API release. Change `SHOPIFY_API_VERSION` in one place when you upgrade.

## 9. Manual Developer Dashboard steps (cannot be done in code)

- Create the Shopify app in the Dev Dashboard.
- Copy the Client ID and Client secret.
- Add the allowed redirect URL(s).
- List the required scopes in the app configuration.
- Install the app on a development store.
- Request protected customer data access and complete the questionnaire.
- Configure a public HTTPS webhook URL (or tunnel) for webhook registration.
- For public distribution, submit the app for Shopify review.

## 10. API endpoints added

### Connection and sync

| Method | Route | What it does |
| --- | --- | --- |
| GET | `/api/integrations/shopify/connect?businessId=&shop=` | Validates the shop domain and ownership, stores a one-time OAuth state (10 minutes), returns the Shopify authorization URL. |
| GET | `/api/integrations/shopify/callback` | Anonymous. Verifies OAuth HMAC and state, exchanges the code for an expiring offline token, stores encrypted tokens, registers webhooks, queues the first sync and redirects to the frontend. |
| GET | `/api/integrations/shopify/status?businessId=` | Connection status, store details, scopes and missing scopes. Never returns tokens. |
| DELETE | `/api/integrations/shopify/disconnect?businessId=` | Deletes the store and, by cascade, all synced Shopify data, jobs and logs for the business. |
| PUT | `/api/integrations/shopify/settings` | Saves the low-stock threshold for the business. |
| POST | `/api/shopify/sync` | Queues a full or incremental sync job. |
| GET | `/api/shopify/sync/status?businessId=` | Latest job, recent jobs and recent sync log entries. |
| POST | `/api/shopify/products/sync?businessId=` | Queues a product sync job. |

### Products

| Method | Route | What it does |
| --- | --- | --- |
| GET | `/api/shopify/products?businessId=&search=&status=&category=&page=&pageSize=` | Paged product list with filters and categories. |
| GET | `/api/shopify/products/{id}?businessId=` | Product detail with variants and images. |
| POST | `/api/shopify/products` | Creates a product on Shopify (`productCreate` + `productVariantsBulkCreate`), then returns the synced product. |
| PUT | `/api/shopify/products/{id}` | Updates a product on Shopify (`productUpdate` + `productVariantsBulkUpdate` + optional bulk create). |
| POST | `/api/shopify/products/{id}/inventory` | Adjusts a variant/location available quantity on Shopify and confirms by re-reading the level. |

### Inventory

| Method | Route | What it does |
| --- | --- | --- |
| GET | `/api/shopify/inventory?businessId=&search=&status=&locationId=&page=&pageSize=` | Paged inventory rows with locations and low/out-of-stock counts. |
| GET | `/api/shopify/inventory/low-stock?businessId=` | Tracked rows at or below the low-stock threshold. |

### Orders

| Method | Route | What it does |
| --- | --- | --- |
| GET | `/api/shopify/orders?businessId=&search=&from=&to=&paymentStatus=&fulfillmentStatus=&page=&pageSize=` | Paged order list with filters. |
| GET | `/api/shopify/orders/{id}?businessId=` | Order detail: items, refunds, fulfillments, transactions, addresses and allowed actions. |
| POST | `/api/shopify/orders/{id}/cancel` | Cancels the order on Shopify (optional restock, notify, refund) and reports whether the async cancel is confirmed. |
| POST | `/api/shopify/orders/{id}/refund` | Creates a refund on Shopify for selected items and returns the updated order. |
| POST | `/api/shopify/orders/{id}/fulfill` | Creates a fulfillment on Shopify for open fulfillment orders with optional tracking details. |

### Customers

| Method | Route | What it does |
| --- | --- | --- |
| GET | `/api/shopify/customers?businessId=&search=&segment=&page=&pageSize=` | Paged customers, segments, high-value threshold and protected data note. |
| GET | `/api/shopify/customers/{id}?businessId=` | Customer detail with recent orders. |

### Analytics

| Method | Route | What it does |
| --- | --- | --- |
| GET | `/api/shopify/analytics/overview?businessId=&preset=&from=&to=` | Store overview: KPIs, previous period, comparison, sales/refund series, top products/categories, recent orders, low stock, customer metrics and notes. |
| GET | `/api/shopify/analytics/sales?businessId=&preset=&from=&to=` | Sales KPIs, sales over time, weekday sales, refund trend and notes. |
| GET | `/api/shopify/analytics/products?businessId=&preset=&from=&to=` | Top products, slow movers, declining products, categories and notes. |
| GET | `/api/shopify/analytics/customers?businessId=&preset=&from=&to=` | Customer metrics, new vs repeat series, segments and notes. |

Presets: `today`, `yesterday`, `last7`, `last30`, `this_month`, `last_month`, `custom` (with `from` and `to` as `yyyy-MM-dd`, UTC, inclusive, up to 366 days).

### Webhooks

| Method | Route | What it does |
| --- | --- | --- |
| POST | `/api/webhooks/shopify` | Anonymous. Verifies HMAC, stores the event idempotently by `X-Shopify-Webhook-Id`, handles `APP_UNINSTALLED` immediately and queues the rest for background processing. |

### AI

| Method | Route | What it does |
| --- | --- | --- |
| POST | `/api/shopify/ai/product` | Generates product description, SEO title/description, captions, hashtags and campaign ideas from one synced product. Spends 1 AI credit on success. |
| POST | `/api/shopify/ai/marketing` | Generates sales and marketing advice from aggregated synced store data for a focus and period. Customer PII is excluded. Spends 1 AI credit on success. |
| POST | `/api/ai/chat` | Existing chat endpoint. When the active business has a connected Shopify store, it adds aggregated Shopify context to the prompt. |

## 11. Analytics definitions and limits

- **Gross sales**: sum of line-item prices (before discounts and refunds) for items on included orders.
- **Discounts**: sum of discount amounts on included orders.
- **Refunds**: refund totals counted on the refund creation date (UTC), across non-cancelled, non-test orders.
- **Returns**: not tracked separately. The API returns `returns: null` and the UI shows "Not tracked".
- **Net sales**: gross sales − discounts − refunds.
- **Total sales**: order totals (including shipping and tax) − refunds.
- **Average order value**: total sales ÷ total orders.
- **Total orders**: non-cancelled, non-test orders created in the period.
- **Units sold**: quantity of items on included orders.
- **Repeat customer rate**: customers with more than one order in the period ÷ known customers with orders in the period. Guest orders have no customer and are excluded from this rate.
- **Product revenue**: line-item discounted total before refunds, for units in the period.
- **Slow movers**: active products with zero sales in the period.
- **Declining products**: products whose revenue is below 80% of the previous equal-length period (when previous revenue is greater than zero).
- **New vs repeat customers (analytics)**: new customers are counted by their first synced order date inside the period.
- **Customer segments (Customers page)**: high value = total spent at least 2× the average spend of customers with spend > 0; inactive = 90+ days since last order or creation; new = created in the last 30 days. Segments can overlap.
- **Dates**: daily buckets use UTC days.
- **Attribution**: there is no ad spend, campaign, UTM or ad attribution data in Shopify orders. Luma does not invent attribution.

## 12. Known limitations

- Product variant create/update sends the variant Title option only. SKU and non-Title option values are not sent for updates; new variants are created with a single "Title" option.
- Order cancellation is asynchronous in Shopify. Luma polls for a short time and returns `confirmed: false` with a clear message when Shopify has not finished yet.
- Returns are not reported separately by the API.
- Protected customer data may be redacted until Shopify approves access.
- Refunds are created with `NO_RESTOCK` restock type.
- Analytics use only synced data. Data is as fresh as the last sync or processed webhook.
- Webhooks require a public HTTPS callback URL. Local development needs a tunnel.
- Each business can connect one Shopify store, and a store domain can belong to only one business.
- Disconnecting deletes synced store data and tokens for that business. The Shopify store itself is not changed.
- AI product copy is never written to Shopify automatically. The user must apply it to the edit form and save.
