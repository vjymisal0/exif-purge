import sharp from 'sharp';
import exifr from 'exifr';

const READ_OPTIONS = { gps: true, tiff: true, exif: true, ifd0: true };

/**
 * Parses the EXIF tags. exifr cannot open WebP and fails on some AVIF files, so
 * those take their EXIF block from sharp. Rejects when neither can read the input,
 * because "no location found" would be a guess.
 */
async function parseTags(imageBuffer) {
  const tags = await exifr.parse(imageBuffer, READ_OPTIONS).catch((error) => ({ errors: [error] }));
  if (!tags?.errors) return tags;

  let exif;
  try {
    ({ exif } = await sharp(imageBuffer).metadata());
  } catch (error) {
    if (Object.keys(tags).length > 1) return tags;
    throw error;
  }
  if (!exif) return tags;

  // JPEG, WebP and AVIF put "Exif\0\0" in front of the block that exifr reads.
  const start = exif.toString('latin1', 0, 6) === 'Exif\0\0' ? 6 : 0;
  return exifr.parse(exif.subarray(start), READ_OPTIONS).catch(() => tags);
}

/** Returns the date, or null for text that is not a date and for a camera clock that was never set. */
function readDate(value) {
  // exifr turns "0000:00:00 00:00:00" into a day in 1899, before any digital photo.
  return value instanceof Date && value.getFullYear() >= 1900 ? value : null;
}

/**
 * Reads EXIF/GPS metadata from an image buffer without modifying it.
 * Useful for warning a user what will be removed before stripping.
 * @param {Buffer} imageBuffer
 * @returns {Promise<{
 *   hasGps: boolean,
 *   latitude: number | null,
 *   longitude: number | null,
 *   make: string | null,
 *   model: string | null,
 *   dateTimeOriginal: Date | null,
 *   orientation: number | string | null,
 * }>}
 */
export async function readExifData(imageBuffer) {
  const data = await parseTags(imageBuffer);

  if (!data) {
    return {
      hasGps: false,
      latitude: null,
      longitude: null,
      make: null,
      model: null,
      dateTimeOriginal: null,
      orientation: null,
    };
  }

  const hasGps = Number.isFinite(data.latitude) && Number.isFinite(data.longitude);

  return {
    hasGps,
    latitude: hasGps ? data.latitude : null,
    longitude: hasGps ? data.longitude : null,
    make: data.Make ?? null,
    model: data.Model ?? null,
    dateTimeOriginal: readDate(data.DateTimeOriginal),
    orientation: data.Orientation ?? null,
  };
}

/**
 * Returns a copy of the image with all EXIF/IPTC/XMP metadata (including GPS
 * location) removed. Visual orientation is preserved by baking any EXIF
 * rotation into the pixel data before the metadata is dropped. Animated GIF and
 * WebP images keep all their frames.
 * @param {Buffer} imageBuffer
 * @returns {Promise<Buffer>}
 */
export async function stripExif(imageBuffer) {
  const { format, pages, orientation } = await sharp(imageBuffer).metadata();
  // sharp cannot rotate an animation, so one with an EXIF rotation still keeps only its first frame.
  const animated = (format === 'gif' || format === 'webp') && pages > 1 && !(orientation > 1);
  return sharp(imageBuffer, { animated }).rotate().toBuffer();
}
