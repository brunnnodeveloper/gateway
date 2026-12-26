# White | Brazilian payment gateway

[![White dashboard showing simulated Brazilian payments and a transaction under review](docs/dashboard.png)](https://brunnnodeveloper.github.io/gateway/)

[https://brunnnodeveloper.github.io/gateway/](https://brunnnodeveloper.github.io/gateway/) · [Video walkthrough](https://brunnnodeveloper.github.io/gateway/walkthrough.mp4) · [brunnojob.tech](https://brunnojob.tech/)

White is a hands-on lab for payment processing and fraud review. The HTTP API, transaction rules, audit events and SQLite storage run locally. Merchants, authorizations, settlement and refunds are simulated. No bank receives a request and no money moves.

[![A BRL 125 Pix charge moves through settlement, a report, a merchant block and a full refund](docs/preview.gif)](https://brunnnodeveloper.github.io/gateway/)

## Try it online

[Try White in your browser](https://brunnnodeveloper.github.io/gateway/). Create a charge, settle it if pending, then choose **Report**. The merchant is blocked immediately. Choose **Dismiss alert** or **Confirm fraud** and apply the decision. The browser demo lets you play both roles without a key. Refresh or use **Reset demo** to clear the in-memory history for both merchants. No payment data leaves the tab. The local edition below uses SQLite and a separate review key.

## Run locally

Install Git and an up-to-date Node.js 24 release. Download the repository once. The application and tests then work offline without npm packages.

```sh
git clone https://github.com/brunnnodeveloper/gateway.git
cd gateway
node --test
node server.mjs
```

1. Open the private dashboard URL printed in the terminal on the same machine. The server listens on 127.0.0.1 port 8787. Opening the HTML file directly skips the API.
2. Keep the separate review key private. Use it only in the review dialog. Restarting the server rotates both credentials. Open the new URL after each restart.
3. Press Ctrl+C to stop. The ignored file `local.sqlite` preserves history. To start fresh, stop the server and move the database to a private backup folder. Back up an older database before starting this release, which translates existing records on first use.

## Payment methods

| Method | Normal scenario |
| --- | --- |
| Pix | Pending until you click **Simulate settlement** |
| Boleto | Pending until simulated settlement of the payment slip |
| Credit card | Immediate simulated approval |
| Debit card | Immediate simulated approval |
| Apple Pay | Simulated wallet approval without a device or SDK |
| Google Pay | Simulated wallet approval without a device or SDK |

Choose **Decline** to reject an attempt without collecting funds. **Post-payment alert** simulates a payment that has already settled and triggered a report. Never enter real financial or personal information.

## White gateway policy

Here, *white gateway* means an operator that refuses to participate in scams, investigates reports and refunds victims. *Black gateway* describes an operator that knowingly enables scammers for a share of the proceeds. These are informal descriptions of conduct. Zero tolerance means acting on every reported signal. It cannot guarantee detection of every scam.

### Reproduce the walkthrough locally

1. Select **Lime House**, enter 125.00, choose **Pix** and click **Create test charge**. Settle the pending charge.
2. Click **Report**. The amount moves from cleared payments to funds on hold. The merchant cannot create or settle charges. Switch to **Sun Studio** to verify that it remains active.
3. Return to Lime House. For a false positive, choose **Dismiss alert** and enter the review key. The merchant can resume only when all alerts are resolved and no fraud has been confirmed.
4. For a confirmed scam, click **Confirm fraud**, enter the key and apply the decision. The merchant is permanently banned. White records a full refund against the original payment. A database transaction commits the payment state, unique refund and audit event together.
5. Report and review each affected payment, including after a ban. Legitimate payments remain intact. Pending charges cannot settle after a ban. Expand the audit log to inspect the latest 50 events in UTC.

## Local API

Use the URL fragment after the hash as the bearer token. Send it in the Authorization header. Keep it out of logs and source control. All POST requests require application/json. Review decisions also require the review key in X-Review.

| Request | Purpose |
| --- | --- |
| GET /api | Read merchants, methods, payments, refunds and recent events |
| POST /api/charge | Create a charge with the body below |
| POST /api/settle | Settle a pending Pix or Boleto payment |
| POST /api/report | Place a paid transaction under review |
| POST /api/clear | Dismiss an alert with reviewer authorization |
| POST /api/confirm | Confirm fraud and record the full refund with reviewer authorization |

```json
{"store":"Lime House","method":"Pix","cents":12500,"scenario":"Normal","request":"27c0db04-15fb-4f28-93d5-64a6dcba0804"}
```

Use integer BRL cents from 1 to 10,000,000. Scenario values are Normal, Decline and Alert. Use a new UUID for each charge. Retry with the identical body to retrieve its current state. Reusing a key with changed fields returns HTTP 409. Other POST routes accept only a payment ID such as `{"id":1}`.

## Security boundaries

- The API validates fields and uses parameterized SQL. Extra fields are rejected. There are no inputs for card numbers, CVVs, tax IDs or bank credentials.
- Host and Origin checks, a restrictive Content Security Policy and a global limit of 240 API calls per minute reduce exposure. Keep the port private.
- The dashboard removes the token from the address bar and uses session storage. One operator has both keys and access to all test merchants. This is a single-user lab.
- SQLite has no built-in encryption here. Protect your device and backups. Someone with filesystem access can change the audit trail.
- Reports and simulated alerts drive detection. There is no live risk scoring, identity verification or bank integration. Real refunds depend on payment network rules. This exercise provides no certification under PCI DSS, LGPD or Brazilian financial regulations.

## About me

I’m [Brunno](https://brunnojob.tech/). I built White to show how Brazilian payment flows, fraud reviews and refunds work together in a local sandbox. Find more of my work on [GitHub](https://github.com/brunnnodeveloper).

## Topics

payment-gateway · pix · boleto · fraud-prevention · cybersecurity · nodejs · sqlite · fintech · educational-project

[MIT license](LICENSE)
