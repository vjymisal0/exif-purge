# Changelog

## 1.1.0

- Stricter check: `readExif` and `hasGpsData` now reject when the input is not an image they can read, such as empty bytes, a web page or a cut-off file. Before, they reported no location, so a failed check looked like a clean photo.
- Fixed `readExif` and `hasGpsData` reporting no location for WebP photos, and for some AVIF photos, that do contain one. `stripExif` already removed it.
- Fixed `stripExif` dropping every frame but the first from animated GIF and WebP files. Frames, delays and the loop count are kept. An animated WebP with an EXIF rotation still keeps only its first frame.
- GPS fields that hold no numbers (`0/0`) no longer count as a location. Before, `hasGps` was `true` with `NaN` coordinates.
- `dateTimeOriginal` is `null` when the camera clock was never set or the text is not a date. Before, it was a day in 1899 or the raw text.
- README: the package works with `require` and needs Node.js 20.9 or later, not 18. The output is encoded again, so it is not identical to the original. New notes on quality, colour profiles, TIFF pages, HEIC and XMP.
- Set the package homepage to https://exif-purge.vijaymisal.tech.

## 1.0.10

- Raise `engines.node` to `>=20.9.0`. The `sharp` 0.35 dependency already required Node 20.9.0, so Node 18 never worked; the field now says so.
- Update sharp to 0.35.6.
- README follows the package standard: default badge style, License and Support sections.

## 1.0.9

- Set the npm `author` field to Vijay Misal (https://github.com/vjymisal0).
- Renamed the GitHub repository to `vjymisal0/exif-purge` to match the package name; the old URL redirects.

## 1.0.6

- Security: bumped `sharp` to 0.35.5 to fix CVE-2026-96889 (GHSA-wq5f-xc86-pv6w) in its bundled librsvg.

## 1.0.5

- Upgraded Sharp to include current security fixes.

## 1.0.4

- Expanded API documentation and documented limitations.

## 1.0.3

- Added CommonJS compatibility without changing the ESM API.

## 1.0.0

- Documented package metadata and release baseline.
