![Dar — Trouver un logement au Maroc](docs/dar.jpg)

## Current mobile backend

Expo now uses Dar Mobile on Supabase. The deployed dar Edge Function authenticates private operations using Supabase Auth. See supabase/functions/dar for its source and fresh project schema. Deploy with gateway JWT verification disabled because public browsing is anonymous and the function validates user tokens internally. Private Storage serves signed photos. Realtime refreshes participant inboxes with a one-minute polling fallback. Configure SMTP and confirmation redirect URLs before public signups. The Edge Function sends best-effort Expo alerts. Configure EAS credentials and EAS_PROJECT_ID first. Paste supabase/confirmation.html into the Auth confirmation template for in-app codes. The Express instructions below apply to the older prototype.

# Dar

Dar is a Moroccan rental marketplace in development. The [React Native and Expo demo](mobile) includes six fictional homes. Search by city or neighborhood, filter by rent, property type or bedrooms, and switch between the map and the feed without losing filters.

## Expo demo

| Search for a home | View the listing |
| --- | --- |
| <img src="docs/explore.png" width="300" alt="Rental feed with city and monthly budget filters"> | <img src="docs/listing.png" width="300" alt="Apartment in Gauthier with rent and contact button"> |

These screenshots come from the Expo web build. Example conversations reset on reload. Guest favorites are saved on this device. Signed-in favorites sync to the server. Signed-in renters and owners can exchange private messages about published homes. The inbox checks for replies every three seconds while open.

## Production web release

The Docker build exports the Expo app and serves it at the root alongside the Express API on the same HTTPS origin. The container requires a database. See [storage setup](DATABASE.md) and use `/api/health` for readiness. Keep all credentials in the server environment. On an empty production database, visitors can publish the first listing or explicitly explore fictional examples.

For local development, run `npm ci` in both the repository root and `mobile`. Start the server from the root. To serve the Expo build from the same origin, run `npx expo export --platform web --output-dir ../dar/assets/pixel8` inside `mobile` and visit `/assets/pixel8/index.html`. The local root path still opens the earlier bilingual prototype.

Additional example photos are from Unsplash. Each numeric image filename in `mobile/photos` corresponds to `https://images.unsplash.com/photo-<filename without .jpg>`. They illustrate fictional homes only.

## Web prototype

The [web prototype](dar) explores French and Arabic layouts, map previews and owner publishing. The map uses Leaflet and OpenStreetMap. Signed-in owners can place a pin, publish a listing with photos, edit it and mark it rented. The Node.js and Express server stores accounts, photos, listings and private messages in SQLite. The Express API also supports [PostgreSQL and Supabase](DATABASE.md). The old Supabase Auth prototype schema is independent.

| Welcome | Arabic search | Owner preview |
| --- | --- | --- |
| ![Welcome screen](dar/review/welcome.png) | ![Right-to-left rental feed](dar/review/ar-home.png) | ![Review a listing before publication](dar/review/create-preview.png) |

## Run the web app and API

Use Node.js 24 or later. From the repository root, run `npm ci` and then `npm start`. Open [localhost:3000](http://localhost:3000).

Set `PORT` to change the listener and `DAR_DATABASE` to select an existing SQLite file. The default is `dar-data.sqlite3` in the repository root. Existing Dar passwords, sessions and avatars use the same database format.

## Map in the Expo demo

Select **Carte** to explore the six sample homes. Search by city or neighborhood and set a monthly budget. Locations are approximate neighborhood points. The Expo web build uses Leaflet with OpenStreetMap tiles. Native builds use react-native-maps. For standalone Android builds, set `GOOGLE_MAPS_ANDROID_KEY` to a restricted Google Maps SDK for Android key in the [Expo app configuration](https://docs.expo.dev/versions/v54.0.0/sdk/map-view/).

<img src="docs/map.png" width="280" alt="Agdal, Rabat on the Expo web map with the 3,200 DH studio selected">

Set `EXPO_PUBLIC_DAR_API_URL` to the reachable HTTPS origin of the Express server for native listing discovery. Expo web defaults to the same origin. The mobile demo displays published homes alongside the six examples. Use **Profil** to register with a confirmed password, choose a profile photo, and manage listings. Use **＋** to add photos, enter details, place a public approximate map pin and preview before posting. Owners can edit, mark a home rented or relist it. Finish publishing before switching tabs as drafts are held in memory.

## Mobile message alerts

In a configured native build, sign in, open Messages and tap **Activer les notifications**. The alert contains a generic message. Tapping it opens the conversation after the server checks membership. Opting out, signing out or reaching session expiry removes the device registration. Re-enable alerts after signing in again.

- Set `EXPO_PUBLIC_DAR_API_URL` to the HTTPS Express origin and `EAS_PROJECT_ID` to the Expo project UUID for the build.
- Android requires a Firebase app for `ma.dar.rentals`. Set `GOOGLE_SERVICES_JSON` to the path of its client configuration and configure FCM v1 credentials in EAS. For iOS, configure the bundle identifier and Apple push credentials in EAS. See [Expo push setup](https://docs.expo.dev/push-notifications/push-notifications-setup/).
- If Expo push security is enabled, set `EXPO_ACCESS_TOKEN` on the Express server only. Keep the server running with persistent SQLite storage for queued alerts and delivery receipts.

Run `node --test` from the repository root for privacy and simulated push tests. To verify device delivery, background the signed-in app, send a message from another account on the same listing, and tap the alert. Remote push requires a native build.
