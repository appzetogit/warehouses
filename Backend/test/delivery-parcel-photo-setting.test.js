// Admin switch "Require parcel photo at handover" (Delivery Cash Limit page).
// On by default; the rider app reads it from /delivery/cash-limit.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const { startApp, stopApp, tokenFor, call, ok } = await import('./helpers/app.js');

let adminToken;
let riderToken;

before(async () => {
    const db = await startApp();
    const adminId = new mongoose.Types.ObjectId();
    await db.collection('admins').insertOne({ _id: adminId, email: 'parcel_photo@example.com', role: 'ADMIN', adminType: 'super_admin', isActive: true });
    adminToken = tokenFor('ADMIN', adminId, { adminType: 'super_admin' });
    const riderId = new mongoose.Types.ObjectId();
    await db.collection('delivery_partners').insertOne({ _id: riderId, name: 'Photo Setting Rider', phone: '9000077002', status: 'approved', createdAt: new Date(), updatedAt: new Date() });
    riderToken = tokenFor('DELIVERY_PARTNER', riderId);
});

after(stopApp);

const riderSees = async () => ok(await call('GET', '/delivery/cash-limit', { as: riderToken }), 'rider reads settings');

test('the parcel photo is required by default', async () => {
    assert.equal((await riderSees()).requireDeliveryPhoto, true);
});

test('an admin can turn it off and on, without touching the cash limits', async () => {
    ok(await call('PATCH', '/admin/delivery-cash-limit', { as: adminToken, body: { deliveryCashLimit: 750 } }), 'set cash limit');

    const off = ok(await call('PATCH', '/admin/delivery-cash-limit', { as: adminToken, body: { requireDeliveryPhoto: false } }), 'turn off');
    assert.equal(off.requireDeliveryPhoto, false);
    const seen = await riderSees();
    assert.equal(seen.requireDeliveryPhoto, false);
    assert.equal(seen.deliveryCashLimit, 750, 'cash limit unchanged');

    ok(await call('PATCH', '/admin/delivery-cash-limit', { as: adminToken, body: { requireDeliveryPhoto: true } }), 'turn on');
    assert.equal((await riderSees()).requireDeliveryPhoto, true);
});

test('only true or false is accepted', async () => {
    const res = await call('PATCH', '/admin/delivery-cash-limit', { as: adminToken, body: { requireDeliveryPhoto: 'no' } });
    assert.equal(res.status, 400);
});
