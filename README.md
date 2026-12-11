# Magic Men Australia

Static front end served by a small Node.js web service, with site content and booking enquiries stored in MongoDB.

## Run locally

Set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `MONGODB_URI` in your shell, then run:

```powershell
npm install
npm run build
npm start
```

Open `http://localhost:3000`. The admin login is at `/admin`. `MONGODB_DB` is optional and defaults to `magicmen`.

## Deploy on Render

Create a **Web Service** from this repository (not a Static Site):

- Build command: `npm install && npm run build`
- Start command: `npm start`
- Node version: `20.19.0` or later

Set these in Render's environment settings; never commit their values:

- `ADMIN_EMAIL`
- `ADMIN_PASSWORD` — use a long, unique password
- `MONGODB_URI` — use a newly rotated Atlas connection string
- `MONGODB_DB` — optional; defaults to `magicmen`
- `NODE_ENV=production`

Create an Atlas database user with read/write access to the selected database and allow the Render service to reach the cluster through Atlas Network Access. Do not expose the database password in source code, logs, or chat.

The service reuses one `MongoClient` and its standard driver pool settings. Monitor Atlas `connections.current` and application response times before changing pool options.

Admin sessions are held in server memory and expire after eight hours; a service restart signs admins out. The `site_content` document is seeded from `data.js` on first startup. Booking enquiries are stored in `booking_enquiries`.
