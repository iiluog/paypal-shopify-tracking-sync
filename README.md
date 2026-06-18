# PayPal ↔ Shopify Tracking Sync

A small Node.js service that automatically copies **shipment tracking numbers from Shopify orders into the matching PayPal transactions**.

PayPal rewards sellers who provide shipment tracking with stronger [Seller Protection](https://www.paypal.com/us/webapps/mpp/security/seller-protection) and faster dispute resolution. Doing this by hand for every order is tedious and error-prone — this script does it for you on a daily schedule.

## How it works

```
PayPal transactions  ──▶  match to Shopify order  ──▶  read tracking  ──▶  push back to PayPal
```

1. **Authenticate** with PayPal using OAuth2 client credentials.
2. **Fetch** the last 30 days of PayPal transactions and keep only completed Shopify payments (`T0006` with the `Shopify` custom field), deduplicated by transaction id.
3. **Match** each transaction to a Shopify order by comparing the PayPal transaction id against the order's gateway authorization code (falling back to the raw receipt payload).
4. **Read** the order's fulfillment tracking (number, carrier, status) from the Shopify Admin GraphQL API.
5. **Push** the tracking details back to the PayPal transaction via the `trackers-batch` endpoint, mapping the carrier to a PayPal-supported code where possible.

The job runs immediately on start and then repeats every 24 hours.

## Tech stack

- **Node.js** (native `fetch`, CommonJS)
- **PayPal REST API** — OAuth2, Transaction Search, Shipment Tracking
- **Shopify Admin GraphQL API** — orders & fulfillments
- **dotenv** for configuration

## Project structure

```
prj/
├── app.js             # Orchestration & scheduling
├── paypalClient.js    # PayPal REST client (auth, transactions, tracking)
└── shopifyClient.js   # Shopify GraphQL client (order lookup, tracking)
```

## Getting started

### Prerequisites

- Node.js 18+ (uses the built-in `fetch`)
- A PayPal REST app (Client ID + Secret)
- A Shopify Admin API access token with order read scopes

### Setup

```bash
git clone https://github.com/<your-username>/paypal-shopify-tracking-sync.git
cd paypal-shopify-tracking-sync
npm install
cp .env.example .env   # then fill in your credentials
```

### Configuration

| Variable                | Description                                                        |
| ----------------------- | ------------------------------------------------------------------ |
| `PAYPAL_CLIENT_ID`      | PayPal REST app client id                                          |
| `PAYPAL_CLIENT_SECRET`  | PayPal REST app secret                                             |
| `PAYPAL_BASE_URL`       | Optional. Live by default; use the sandbox URL for testing         |
| `SHOPIFY_SHOP_NAME`     | Your store handle (the `xxx` in `xxx.myshopify.com`)               |
| `SHOPIFY_ACCESS_TOKEN`  | Shopify Admin API access token                                     |
| `SHOPIFY_API_VERSION`   | Admin API version, e.g. `2024-10`                                  |

### Run

```bash
npm start
```

## Notes

- Credentials are read from environment variables and never committed (`.env` is git-ignored).
- Carriers not natively supported by PayPal are submitted as `OTHER` with their original name preserved.
- Errors on a single transaction are logged and skipped so one bad order never stops the whole sync.

## License

[MIT](./LICENSE)
