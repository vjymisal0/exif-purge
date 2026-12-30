import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { readExif, stripExif, hasGpsData } from '../src/index.js';

async function makeJpegWithExif() {
  const raw = Buffer.alloc(64 * 64 * 3, 128);
  return sharp(raw, { raw: { width: 64, height: 64, channels: 3 } })
    .jpeg()
    .withExifMerge({ IFD0: { Make: 'TestMake', Model: 'TestModel' } })
    .toBuffer();
}

async function makePlainJpeg() {
  const raw = Buffer.alloc(32 * 32 * 3, 200);
  return sharp(raw, { raw: { width: 32, height: 32, channels: 3 } }).jpeg().toBuffer();
}

test('readExif reports embedded make/model', async () => {
  const buffer = await makeJpegWithExif();
  const data = await readExif(buffer);

  assert.equal(data.make, 'TestMake');
  assert.equal(data.model, 'TestModel');
  assert.equal(data.hasGps, false);
  assert.equal(data.latitude, null);
});

test('readExif returns empty data for an image with no EXIF', async () => {
  const buffer = await makePlainJpeg();
  const data = await readExif(buffer);

  assert.equal(data.make, null);
  assert.equal(data.hasGps, false);
});

test('stripExif removes all EXIF fields', async () => {
  const buffer = await makeJpegWithExif();
  const stripped = await stripExif(buffer);
  const data = await readExif(stripped);

  assert.equal(data.make, null);
  assert.equal(data.model, null);
  assert.equal(data.orientation, null);
});

test('stripExif preserves pixel dimensions for a non-rotated image', async () => {
  const buffer = await makeJpegWithExif();
  const stripped = await stripExif(buffer);

  const before = await sharp(buffer).metadata();
  const after = await sharp(stripped).metadata();

  assert.equal(after.width, before.width);
  assert.equal(after.height, before.height);
});

test('hasGpsData returns false when there is no GPS data', async () => {
  const buffer = await makeJpegWithExif();
  assert.equal(await hasGpsData(buffer), false);
});

test('accepts a file path', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'strip-exif-'));
  const filePath = join(dir, 'test.jpg');
  try {
    await writeFile(filePath, await makeJpegWithExif());
    const stripped = await stripExif(filePath);
    const data = await readExif(stripped);
    assert.equal(data.make, null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('rejects unsupported input types', async () => {
  await assert.rejects(() => readExif(12345), TypeError);
});

const GPS = {
  GPSLatitudeRef: 'S',
  GPSLatitude: '48/1 52/1 36/1',
  GPSLongitudeRef: 'W',
  GPSLongitude: '123/1 23/1 36/1',
};

function blankImage() {
  return sharp({ create: { width: 32, height: 16, channels: 3, background: '#808080' } });
}

for (const format of ['jpeg', 'png', 'webp', 'avif']) {
  test(`readExif finds the location in a ${format} file, and stripExif removes it`, async () => {
    const photo = await blankImage()[format]().withExif({ IFD0: { Make: 'TestMake' }, IFD3: GPS }).toBuffer();
    const data = await readExif(photo);

    assert.equal(data.hasGps, true);
    assert.ok(Math.abs(data.latitude + 48.876667) < 1e-5);
    assert.ok(Math.abs(data.longitude + 123.393333) < 1e-5);
    assert.equal(data.make, 'TestMake');
    assert.equal(await hasGpsData(photo), true);
    assert.equal(await hasGpsData(await stripExif(photo)), false);
  });
}

for (const [name, bytes] of [
  ['empty input', Buffer.alloc(0)],
  ['text', Buffer.from('hello, this is not an image')],
  ['a web page', Buffer.from('<!doctype html><title>Sign in</title>')],
]) {
  test(`readExif and hasGpsData reject ${name} instead of reporting no location`, async () => {
    await assert.rejects(() => readExif(bytes), /input buffer/i);
    await assert.rejects(() => hasGpsData(bytes), /input buffer/i);
  });
}

test('formats with no EXIF still read as empty', async () => {
  for (const format of ['webp', 'avif', 'gif', 'tiff']) {
    const data = await readExif(await blankImage()[format]().toBuffer());
    assert.equal(data.hasGps, false);
    assert.equal(data.make, null);
  }
});

test('GPS fields that hold no numbers are not a location', async () => {
  const empty = { ...GPS, GPSLatitude: '0/0 0/0 0/0', GPSLongitude: '0/0 0/0 0/0' };
  const data = await readExif(await blankImage().jpeg().withExif({ IFD3: empty }).toBuffer());

  assert.equal(data.hasGps, false);
  assert.equal(data.latitude, null);
  assert.equal(data.longitude, null);
});

test('dateTimeOriginal is null when the camera clock was never set or the text is not a date', async () => {
  for (const DateTimeOriginal of ['0000:00:00 00:00:00', '    :  :     :  :  ', 'not a date at all!!']) {
    const photo = await blankImage().jpeg().withExif({ IFD2: { DateTimeOriginal } }).toBuffer();
    assert.equal((await readExif(photo)).dateTimeOriginal, null, DateTimeOriginal);
  }
  const photo = await blankImage().jpeg().withExif({ IFD2: { DateTimeOriginal: '2026:01:02 03:04:05' } }).toBuffer();
  assert.deepEqual((await readExif(photo)).dateTimeOriginal, new Date(2026, 0, 2, 3, 4, 5));
});

test('stripExif keeps every frame, the delays and the loop count of an animation', async () => {
  const frames = await Promise.all(
    ['red', 'green', 'blue'].map((background) =>
      sharp({ create: { width: 20, height: 10, channels: 3, background } }).png().toBuffer(),
    ),
  );
  for (const format of ['gif', 'webp']) {
    const animation = await sharp(frames, { join: { animated: true } })
      [format]({ delay: [100, 200, 300], loop: 2 })
      .withExif({ IFD0: { Make: 'TestMake' } })
      .toBuffer();
    const stripped = await stripExif(animation);
    const { pages, pageHeight, delay, loop, exif } = await sharp(stripped, { animated: true }).metadata();

    assert.deepEqual({ pages, pageHeight, delay, loop, exif }, { pages: 3, pageHeight: 10, delay: [100, 200, 300], loop: 2, exif: undefined }, format);
  }
});

test('stripExif bakes the EXIF rotation into the pixels', async () => {
  const photo = await blankImage().jpeg().withMetadata({ orientation: 6 }).toBuffer();
  const { width, height, orientation } = await sharp(await stripExif(photo)).metadata();

  assert.deepEqual({ width, height, orientation }, { width: 16, height: 32, orientation: undefined });
});
