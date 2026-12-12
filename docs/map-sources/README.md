# Iran boundary snapshot

Source metadata: https://www.geoboundaries.org/api/current/gbOpen/IRN/ADM1/

Pinned source: https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/IRN/ADM1/geoBoundaries-IRN-ADM1_simplified.geojson

Retrieved 2026-12-09. Boundary ID `IRN-ADM1-17685810`, represented year 2017, upstream build Nov 02, 2026. This is a versioned historical geographic dataset, not a claim of current official cadastral boundaries. Metadata and the downloaded source are retained unchanged in content as JSON in this folder.

Source: OpenStreetMap contributors / Wambacher, distributed by geoBoundaries gbOpen. License reported by upstream: Open Data Commons Open Database License 1.0 (ODbL). Attribution: © OpenStreetMap contributors. https://www.openstreetmap.org/copyright

The license text is included in `ODbL-1.0.txt`, obtained from https://raw.githubusercontent.com/spdx/license-list-data/main/text/ODbL-1.0.txt . Canonical license: https://opendatacommons.org/licenses/odbl/1-0/ . The derived boundary database `iran-provinces.vector.json` is made available under ODbL 1.0 as well. This applies to the geographic database; it does not change the application's code license.

Preparation: `node scripts/prepare-iran-map.cjs` from the repository root. This is an authoring command, not part of application startup or build. It reads only the pinned local source, groups all geometry by the 31 province names, projects with Web Mercator and rounds projected coordinates to 0.01 document units at a width of 1000. Polygon holes remain separate from other polygons. The server editor contains small SHA-256/length descriptors; the exact published geometry files are fetched on demand from the same authorized application origin. No external geographic service is contacted.

The API metadata advertises `admUnitCount: 33`. The downloaded geometry contains two features named Mazandaran. The derived database groups all pieces by province name, retaining the polygons rather than discarding one piece. The local name mapping has 31 named provinces, including Tehran whose source `shapeISO` is null. IDs retain historical upstream codes as stable local identifiers, with `IR-TEHRAN` explicitly assigned for Tehran; these IDs must not be interpreted as a current ISO 3166-2 catalog. Persian names are an explicit editorial mapping in the preparation source.

Label positions use the largest exterior polygon's area centroid. Label collision avoidance measures text using the current font, prioritizes cities with records and then uses stable population/region priorities; typography and placement need owner runtime review. No hotel records, hotel counts or hotel location estimates are invented.

## Cities

The current catalog comes from the full Iran extract, not just capitals. `geonames-iran-places-source.tsv` retains 69,673 active populated-place rows (PPL/PPLA/PPLA2/PPLA3/PPLA4/PPLC/PPLG). `geonames-iran-fa-names-source.tsv` retains 102,562 alternate-name rows explicitly tagged `fa` for those places. They were retrieved on 2026-12-10 from `export/dump/IR.zip` and `export/dump/alternatenames/IR.zip`; source URLs, archive SHA-256 values, selection and counts are in `geonames-iran-source-metadata.json`. The data includes villages and other settlements; this is not an official municipal city classification. The source format/license notice is in `geonames-readme.txt` (CC BY 4.0).

Preferred current Persian labels are selected from language-tagged names; colloquial/historical labels are excluded from canonical selection. Missing Persian labels fall back to the source name without inventing a translation. Coordinates, English names and population come from GeoNames. The original 31-capital subset/metadata remains for provenance and mapping GeoNames administrative codes to the stable local province IDs. All full-catalog names used for matching are indexed once; background map labels are bounded to 200 candidates while cities with project/hotel records have priority. Ambiguous names, conflicting province hints and unmatched locations are not guessed.

The prepared JSON uses `cityEncoding: "tuple-v1"` to avoid repeating field names across the large catalog. The world renderer shares this catalog rather than embedding a second copy. The server publish includes the exact geometry/catalog files, and the historical inline renderer remains compatible. PFB-AUD-06 removes geographic data from initial HTML; the default world country map does not require the Iran catalogue. Browser startup/heap and actual rendering performance remain for isolated runtime qualification.

These are place reference locations. They are never presented as precise hotel coordinates. Other locations are supported when an authoritative Hotel Context supplies a city name and valid coordinates; city counts then use a representative supplied coordinate. Ambiguous names without coordinates or a unique gazetteer match remain unmapped. Province totals can use the province identity without claiming exact hotel positions.

## World boundaries

`natural-earth-countries-source.geojson` is Natural Earth's public-domain 1:110m admin-0 dataset pinned to commit `9380cca83db5f9aef52d5e762765100745f84b27` in `nvkelso/natural-earth-vector`. Metadata and license reference are in `natural-earth-metadata.json`. Country names in Persian and English are the dataset's NAME_FA and NAME_EN fields; no translated country list is invented. World geometry uses an equirectangular projection and the same SVG renderer/options/marker layout as Iran Resume. This is a general-purpose cartographic map and does not resolve disputed borders. No current cadastral accuracy is claimed.

Embedded blocks include `nsp-world-map-data`, `nsp-iran-map-data` and `nsp-resume-map`. The preparation utility also synchronizes website, SVG import, text-overflow and Hotel Context/pagination modules into the real server editor template. When editing these modules, rerun the preparation command to update their inline blocks. No standalone renderer or separate PDF implementation is introduced.
