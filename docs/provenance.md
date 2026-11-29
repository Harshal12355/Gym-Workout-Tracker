# Shipped content

The catalog contains the 510 factual exercise names and metadata extracted from the supplied reference APK. Its recorded source hash remains in catalog/exercises.json. No reference instructions, illustrations, videos, or decompiled code are included in the app build. REA evidence remains research-only.

DM Sans is self-hosted from the Google Fonts `ofl/dmsans` repository and licensed under the SIL Open Font License in public/FONT-LICENSE.txt. Lucide supplies interface icons under its package license. The app icon is original geometric SVG.

Exercise photos, steps and muscles for mapped exercises come from Free Exercise DB (https://github.com/yuhonas/free-exercise-db), released under the Unlicense (public domain), pinned at commit f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5 (`catalog/free-exercise-db.source.json`). Each mapping is listed in `catalog/exercise-content-map.json` and was checked by an independent reviewer (`research/exercise-mapping-verdicts.csv`). Photos are served from `public/exercise-images/` and are not part of the offline precache.

The bundled food database is built by `tools/build_food_db.mjs` from USDA FoodData Central, SR Legacy (release 2018-04, https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip, sha256 b80817294b8850530aaedf2e515c02593b1824f763a0ff356e5c2081643e6fd0). USDA publishes it under CC0 1.0 (public domain). The output is `public/food/usda-sr-legacy.v1.json`; it is fetched on first use and cached, not precached.

Barcode scanning looks products up in Open Food Facts (https://world.openfoodfacts.org), whose database is available under the Open Database License (ODbL) with contents under the Database Contents License. The app sends only the barcode number to its public API, shows the attribution "Data: Open Food Facts (ODbL)" with a link beside results, and caches looked-up products in the browser. Nothing from Open Food Facts is bundled in the build.
