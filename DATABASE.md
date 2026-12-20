# Dar database and API

Run Express on Node.js 24 with `npm ci` and `npm start`. Expose it through HTTPS. Expo clients need only the public API origin. Secure session cookies carry authentication.

## Storage options

- Local development defaults to SQLite in `dar-data.sqlite3`. Point `DAR_DATABASE` at another SQLite file when needed. For a single production instance, the file must live on a persistent volume.
- For PostgreSQL 14 or later, set `DATABASE_URL` in the **server's secret store**. This takes precedence over `DAR_DATABASE`. Startup checks the connection and installs [postgres.sql](postgres.sql) inside a transaction. Each instance opens at most five connections.
- With `NODE_ENV=production` the server requires an explicit storage choice. A failed database connection stops startup. The readiness probe at `GET /api/health` checks a table and returns HTTP 200 or 503.

## Supabase

1. Choose a direct PostgreSQL connection or the **session pooler** in the project's Connect panel. The API sets a session search path, so transaction pooling is incompatible. Use a dedicated role with permission to connect and create the private `dar_app` schema and its objects.
2. Put the PostgreSQL URI in `DATABASE_URL`. Percent-encode special characters in the password. Remote connections require verified TLS. If the certificate chain requires a provider CA, set `DAR_DATABASE_CA` to its PEM contents. Loopback development connections use plaintext.
3. Keep `dar_app` private and outside the Supabase Data API's exposed schemas. The server handles accounts, sessions, photos, listings, messages, saved homes and notification jobs. The separate prototype under `supabase/migrations` uses Supabase Auth, public tables and Storage. Express uses its own schema and requires none of those migrations.
4. Start the server, check `/api/health`, enable database backups and monitor storage. Photos are stored in the database. Keep the DSN and all privileged keys out of the mobile build, Git and client logs.

## Optional migration from SQLite

Changing the database URL selects a separate store. To move an existing Dar installation, stop writes and back up both databases first. Supply the path to the existing SQLite file as `DAR_DATABASE` and the destination as `DATABASE_URL` in a trusted server shell, then run `node import-sqlite.js` once. The importer reads a snapshot and requires an empty Dar destination. It copies accounts, password hashes, photos, listings, conversations, messages and favorites in one transaction, preserving IDs. An interrupted import leaves the source intact. Verify the reported counts and sign in again before switching clients. Sessions, login attempts, push tokens and queued notifications stay behind. Users can re-enable notifications after signing in.

## Verification

Use `node --test` for SQLite. To run the PostgreSQL and migration checks too, supply `DAR_TEST_POSTGRES_URL` pointing to a **local test cluster** with database creation privileges. The tests create and drop temporary databases with random names. They ignore the production `DATABASE_URL` and simulate notification delivery.

### Managed production schema

A restricted application login can run with no migration privileges. In a new database, run `postgres.sql` inside a transaction as the schema owner followed by `postgres-runtime.sql` once. Set a strong random password on that role through secure provisioning. Configure Express with that role's connection URI, verified TLS, and `DAR_SCHEMA_MANAGED=1`. In this mode startup checks access without modifying the schema. Apply future migrations and grants as the schema owner before deploying the dependent server release.

The container sets `DAR_PUSH_WORKER=off` for a web-only deployment so an idle instance can sleep. Enable the worker on an always-on instance when configuring native push delivery. The inbox works independently.
