# exif-purge

[![npm version](https://img.shields.io/npm/v/exif-purge.svg)](https://www.npmjs.com/package/exif-purge)
[![npm downloads](https://img.shields.io/npm/dm/exif-purge.svg)](https://www.npmjs.com/package/exif-purge)
[![CI](https://github.com/vjymisal0/exif-purge/actions/workflows/ci.yml/badge.svg)](https://github.com/vjymisal0/exif-purge/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Strip EXIF, GPS, and other metadata from images before upload or storage - and optionally inspect what's embedded first.

Photos taken on phones and cameras routinely embed the exact GPS coordinates where they were shot, plus device make/model and timestamps. Apps that let users upload photos and don't strip this data can leak a user's precise location.

## Module format

Works with `import` and with `require`. All three functions return promises in both.

## Install

```bash
npm install exif-purge
```

Requires Node.js 20.9 or later. Uses [`sharp`](https://sharp.pixelplumbing.com/) for image processing and [`exifr`](https://github.com/MikeKovarik/exifr) for reading metadata.

## Usage

```js
import { stripExif, readExif, hasGpsData } from 'exif-purge';

// Remove all EXIF/GPS/IPTC/XMP metadata, get back a clean Buffer.
// EXIF rotation is applied to the pixels, so the photo stays the right way up.
const cleanBuffer = await stripExif('photo.jpg');

// Inspect what's embedded before you strip it, e.g. to warn a user.
const info = await readExif('photo.jpg');
// { hasGps: true, latitude: 18.44, longitude: 73.86, make: 'samsung', model: 'SM-A525F', ... }

// Quick boolean check.
if (await hasGpsData('photo.jpg')) {
  console.warn('This photo contains GPS location data.');
}
```

All three functions accept a file path (`string`), an `http(s)` URL (`string`), or image bytes (`Buffer` / `Uint8Array`).

## API

### `stripExif(input)`

Returns `Promise<Buffer>` - the image re-encoded with all EXIF, IPTC, and XMP metadata removed. Any EXIF rotation is applied to the pixels first, so the photo stays the right way up.

- The image is encoded again in the same format with sharp's default settings (JPEG and WebP quality 80), so a JPEG loses a little quality and its size changes. SVG comes back as PNG.
- Colours are converted to sRGB and the colour profile is dropped. A 16-bit PNG becomes 8-bit.
- Animated GIF and WebP files keep all their frames. A multi-page TIFF keeps only its first page.
- An input that is not an image sharp can decode rejects with sharp's error. The prebuilt sharp does not decode HEIC photos.

### `readExif(input)`

Returns `Promise<ExifData>`:

```ts
interface ExifData {
  hasGps: boolean;
  latitude: number | null;
  longitude: number | null;
  make: string | null;
  model: string | null;
  dateTimeOriginal: Date | null;
  orientation: number | string | null;
}
```

Reads JPEG, PNG, WebP, AVIF, TIFF and HEIC. Fields that are missing are `null`. An input that cannot be read as an image rejects, so "no location" is never a guess about a file that failed to open.

Only EXIF is read. A location stored only in XMP is not reported, but `stripExif` removes it. `dateTimeOriginal` has no time zone in the file and is read as local time.

### `hasGpsData(input)`

Returns `Promise<boolean>` - `true` if the image's EXIF data holds GPS coordinates. Rejects if the input is not an image.

## Security and privacy

Use this package before storing or sharing images when metadata privacy matters. Verify the output and remember that pixels can still contain identifying information.

## License

MIT

## Support

[Sponsor this project on GitHub](https://github.com/sponsors/vjymisal0) or [buy me a coffee](https://buymeacoffee.com/vjymisal0).
