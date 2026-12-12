// The delivery app uploads its profile photo as base64 inside JSON. A real
// photo is far bigger than the default 100 KB JSON limit, which answered
// "request entity too large" (413) before the route ran.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import sharp from 'sharp';

const { startApp, stopApp, tokenFor, call } = await import('./helpers/app.js');

let db;
let riderToken;

before(async () => {
    db = await startApp();
    const _id = new mongoose.Types.ObjectId();
    await db.collection('delivery_partners').insertOne({
        _id,
        name: 'Photo Rider',
        phone: '9000077001',
        status: 'approved',
        vehicleNumber: 'MH14PH1001',
        createdAt: new Date(),
        updatedAt: new Date(),
    });
    riderToken = tokenFor('DELIVERY_PARTNER', _id);
});

after(stopApp);

/** A noisy JPEG of about `kb` kilobytes, as base64. */
async function photoBase64(width, height) {
    const raw = Buffer.alloc(width * height * 3);
    for (let i = 0; i < raw.length; i += 1) raw[i] = (i * 2654435761) >>> 24;
    const jpeg = await sharp(raw, { raw: { width, height, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
    return jpeg.toString('base64');
}

test('a photo of several hundred KB uploads instead of 413', async () => {
    const base64 = await photoBase64(900, 900);
    assert.ok(base64.length > 300 * 1024, `test photo should be big, got ${base64.length} chars`);
    const res = await call('POST', '/delivery/profile/photo-base64', {
        as: riderToken,
        body: { base64, mimeType: 'image/jpeg' },
    });
    assert.notEqual(res.status, 413, 'still refused as too large');
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));
});

test('other JSON routes keep the small limit', async () => {
    const res = await call('PATCH', '/delivery/profile', {
        as: riderToken,
        body: { name: 'x'.repeat(200 * 1024) },
    });
    assert.equal(res.status, 413);
});
