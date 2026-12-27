# Deployment and closed-app reminders

Closed-app reminders use the phone's clock and time zone, plus a Cloudflare Worker that checks the saved repayment schedule hourly and sends Web Push notifications. The browser does not reliably run scheduled code after a PWA is closed, so local-only reminders cannot guarantee closed-app delivery.

Cloudflare KV stores only the push subscription, reminder dates/frequency/loan term metadata/lead time, device time zone, and hashed event markers. Customer names, addresses, phone numbers, and loan amounts remain in the browser. Push notifications use generic text. KV does not need a SQL database or migration.

## GitHub setup

1. Generate one VAPID key pair from this repository:

   ```sh
   npm run generate:vapid
   ```

2. Add the printed values in the `npf-mobile-calculator` GitHub repository:
   - Actions variable `VAPID_PUBLIC_KEY` = the public key.
   - Actions secret `VAPID_PRIVATE_KEY` = the private key value printed by the generator.
   - Actions secret `CLOUDFLARE_API_TOKEN` = a Cloudflare account token with **Workers Scripts: Edit**, **Cloudflare Pages: Edit**, and **Workers KV Storage: Edit** permissions for the account in the workflow.
3. Push to `main` or manually run **Deploy mobile calculator** in GitHub Actions. The workflow creates the Pages project and KV namespace if they do not exist, deploys the PWA and scheduled Worker, and uploads the VAPID private key to the Worker as a Cloudflare secret.

The Cloudflare account ID is public and is configured in the Wrangler files and workflow. The Cloudflare API token is only used by GitHub Actions; it is not stored in the app or deployed to the Worker. Do not paste secrets into source control or chat.

If a VAPID key pair is regenerated, update both GitHub values together. Existing browser subscriptions must be re-enabled after changing the public key.

## Device behavior

Users must install/open the PWA in a browser that supports Web Push and allow notifications. On iOS, Web Push requires an installed Home Screen web app on supported iOS versions. The notification sound follows phone/browser notification settings; a web app cannot force the alarm-ringer channel. Vibration and app-icon badges are best-effort and depend on OS/browser support and settings.

The Worker checks schedules hourly, so an alert may arrive up to about an hour after the selected reminder date begins in the device's time zone. Delivery also requires an internet connection and an active browser push service.
