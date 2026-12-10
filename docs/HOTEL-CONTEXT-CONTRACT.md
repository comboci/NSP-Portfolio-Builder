# Hotel Context — V352 source contract

The configured upstream is the existing NSPOffice REST PortfolioController, not an assumed NSGraphQL endpoint. No NSGraphQL deployment has been verified. This integration is source-only and has not been run against a live service.

Server-side configuration keys (leave empty until the owner configures the actual service):

- `Portfolio:HotelSource:BaseUrl` / environment `Portfolio__HotelSource__BaseUrl`: NSPOffice application root, including its application path if hosted under one.
- `Portfolio:HotelSource:BearerToken` / environment `Portfolio__HotelSource__BearerToken`: authorized upstream bearer token. Keep it in server-managed configuration; never put it in a project, browser form or exported JSON.

The adapter only issues GET requests to the configured root: the verified portfolio and project-image endpoints described below. Redirects are disabled, JSON responses are bounded to 4 MiB, raster responses to 10 MiB, and the request timeout is 15 seconds. No client-supplied URL or database connection is used. Existing Portfolio manager authorization applies to the new proxy routes; Reader access remains summary-only.

Portfolio routes:

- `GET /api/v1/hotel-context/profiles`: available upstream resume profiles.
- `GET /api/v1/hotel-context/snapshot?profileId=<positive integer>`: one validated snapshot candidate. The client validates it before replacing the persisted snapshot.
- `GET /api/v1/hotel-context/images?profileId=...&projectId=...`: verified source role metadata. The project must belong to the selected resume profile.
- `GET /api/v1/hotel-context/image?profileId=...&projectId=...&fileId=...`: assigned raster bytes from the real NSPOffice ProjectImagesController. Membership/role assignment, MIME type and size are checked; the upstream endpoint also enforces its own Projects.View/ownership/integrity rules.

The API source file changed in the sibling checkout is:

`G:/ChatGPT/outputs/NSPOffice/NSP Office 2/src/NSPOffice.Api/Controllers/PortfolioController.cs`

Only its existing read-only projects response was extended with actual country/coordinate/description/modification fields. Country code/name and city/province names are resolved from the existing normalized relations, in bounded batch reads. Legacy strings remain fallbacks when there is no relation. No NSPOffice schema, authentication, write route or database was changed. The existing ProjectImagesController supplies images without modifying that controller or its source files/assets.

## Persisted control

Each control is an item in the existing portfolio `nspDataControls` collection, with generated `id`, `type: "hotelContext"`, `name`, empty `entries`, `sourceProfileId` and optional `snapshot`. The ID is the binding key. The tray selects it into Properties; Delete respects object/history references and Refresh reuses its selected profile. Convert To has been removed. Prior local `nspHotels` records remain available for old components and are not migrated or deleted.

Snapshot shape: `schemaVersion: 1`, `source: { provider: "NSPOffice", profileId: string }`, an ISO `loadedAt`, and at most 2000 `records`. Every record has unique stable `recordId` plus `projectId` and/or `hotelId`. Optional map fields include cityFa/cityEn, provinceFa/provinceEn, countryCode, cityGeonamesId, provinceId, latitude and longitude. Coordinates must appear as a valid numeric pair. Optional display fields include generic hotelName, hotelNameFa/hotelNameEn, projectName, stars, projectYear, description, resumeText, implementedSystems, hotelImages, logo and lastModified.

The current upstream's `Id` is a Project ID. It becomes recordId/projectId and is **never** fabricated into a Hotel ID. Hotels mode counts distinct hotelId values; Projects mode counts distinct projectId values. The UI explains when the current snapshot has no Hotel IDs. A failed refresh retains the last valid snapshot and its last successful synchronization timestamp. Profile changes preserve the prior snapshot explicitly as cached data until a successful new load.

Names not supplied bilingually remain unavailable in that language. Generic PropertyName, Country and City strings are preserved for display. The adapter does not invent English translations, resume text, logos, Hotel IDs or coordinates. The current model has no authoritative Hotel ID or assigned hotel-logo role; those remain unavailable rather than being fabricated from a Project ID or an arbitrary photo.

`Load Images` explicitly copies the four assigned source roles Large/Small/Square/Rectangle into the existing portfolio asset pipeline. Requests are bounded and sequential, cancellable, scope-guarded and permission-checked by both servers. Original image bytes/files are never modified. The browser decodes and checks dimensions before registering a local asset; snapshots store `assetId` and source IDs, not an internal URL or credential. Failed project-image loads preserve that project's prior image refs; progress/partial failure is visible. Text refresh retains verified cached image refs when its endpoint does not supply image fields. Image-cache-only updates refresh rendering without regenerating all continued pages.

## Binding and pagination

Hotel Names/View/Grid bind by `hotelContextId`; maps bind by `mapOptions.hotelContext`. Existing `hotelIds`, built-in definition IDs and `hotelText` identifiers stay compatible. Context filters/sorting are stored in the normalized `nspOptions`; continued pages use stable record IDs.

Hotel Names pagination fits whole records with the shared layout/renderer. Hotel View produces one record per page. One page can have one repeating owner. Generated pages carry `nspRepeat` with source identities and a SHA-256 baseline; changed/locked continuations block regeneration and can be detached explicitly. Regeneration retains existing page/object/layer identities where possible and replaces managed pages through the existing `V.gePageTxn` durable receipt/history path, without appending duplicates. A valid empty result removes only unchanged managed continuations. Portfolio copying remaps repeat-source identities and invalidates prior clean evidence rather than pretending copied pages have already been accepted. Loading, stale-scope responses, and source changes are guarded. Context references are checked during full import and scoped page persistence. All of these paths await owner runtime acceptance.

No live endpoint, token, database record, runtime, browser, build or automated test was accessed during implementation.
