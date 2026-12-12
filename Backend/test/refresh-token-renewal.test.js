/**
 * A refresh token lasts JWT_REFRESH_EXPIRES (30 days). One that is more than
 * JWT_REFRESH_RENEW_AFTER (1 day) old is replaced by a fresh full-length token
 * the next time it is used, so a device in regular use is never signed out.
 * The old token keeps working until its own expiry (older app builds ignore the
 * new one) but is renewed only once.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';

const { startApp, stopApp, call, ok } = await import('./helpers/app.js');

let db;
let m;

before(async () => {
    db = await startApp();
    const auth = await import('../src/core/auth/auth.service.js');
    const { Otp } = await import('../src/core/otp/otp.model.js');
    const { RefreshToken } = await import('../src/core/refreshTokens/refreshToken.model.js');
    const { config } = await import('../src/config/env.js');
    m = { auth, Otp, RefreshToken, config };
});

after(stopApp);

const DAY = 86_400_000;
let phoneSeq = 0;
const nextPhone = () => `97654${String(++phoneSeq).padStart(5, '0')}`;

const sellerLogin = async () => {
    const phone = nextPhone();
    await db.collection('sellers').insertOne({
        sellerName: `Store ${phone}`, ownerPhone: phone, status: 'approved', approvedAt: new Date(), tokenVersion: 0,
    });
    await m.Otp.findOneAndUpdate(
        { phone },
        { $set: { otp: '1234', expiresAt: new Date(Date.now() + 60_000), attempts: 0 } },
        { upsert: true },
    );
    return m.auth.verifySellerOtpAndLogin(phone, '1234', null, 'web');
};

/**
 * Replaces a session's refresh token with an identical one issued `ageMs` ago,
 * as if the device had signed in that long ago.
 */
const ageRefreshToken = async (refreshToken, ageMs, { legacy = false } = {}) => {
    const { iat, exp, jti, ...claims } = jwt.verify(refreshToken, m.config.jwtRefreshSecret);
    const issuedAt = Math.floor((Date.now() - ageMs) / 1000);
    const aged = jwt.sign(
        { ...claims, iat: issuedAt, exp: issuedAt + 30 * 86_400 },
        m.config.jwtRefreshSecret,
        { jwtid: crypto.randomUUID() },
    );
    const update = { $set: { token: aged } };
    // A token issued before renewal shipped has neither field.
    if (legacy) update.$unset = { sessionId: '', rotatedAt: '' };
    await m.RefreshToken.collection.updateOne({ token: refreshToken }, update);
    return aged;
};

const refresh = (refreshToken) => call('POST', '/auth/refresh-token', { body: { refreshToken } });
const me = (accessToken) => call('GET', '/auth/me', { as: accessToken });

test('a new sign-in gets a 30-day refresh token', async () => {
    const { refreshToken } = await sellerLogin();
    const doc = await m.RefreshToken.findOne({ token: refreshToken }).lean();
    const days = (doc.expiresAt - doc.createdAt) / DAY;
    assert.ok(days > 29.9 && days < 30.1, `lifetime was ${days} days`);
    assert.ok(doc.sessionId, 'carries a session id');
});

test('a refresh token under a day old is handed back unchanged', async () => {
    const { refreshToken } = await sellerLogin();
    const res = ok(await refresh(refreshToken), 'refresh');
    assert.equal(res.refreshToken, refreshToken);
    assert.equal(await m.RefreshToken.countDocuments({ token: refreshToken }), 1);
});

test('a refresh token over a day old is renewed for another 30 days', async () => {
    const login = await sellerLogin();
    const old = await ageRefreshToken(login.refreshToken, 2 * DAY);

    const res = ok(await refresh(old), 'refresh');
    assert.notEqual(res.refreshToken, old, 'a new refresh token is returned');
    ok(await me(res.accessToken), 'new access token works');

    const [oldDoc, newDoc] = await Promise.all([
        m.RefreshToken.findOne({ token: old }).lean(),
        m.RefreshToken.findOne({ token: res.refreshToken }).lean(),
    ]);
    assert.ok(oldDoc.rotatedAt, 'old token is marked renewed');
    assert.equal(newDoc.sessionId, oldDoc.sessionId, 'same session');
    const days = (newDoc.expiresAt - Date.now()) / DAY;
    assert.ok(days > 29.9 && days < 30.1, `renewed lifetime was ${days} days`);

    // The renewed token is what the device uses from now on; it is fresh, so no further renewal.
    const again = ok(await refresh(res.refreshToken), 'refresh with renewed token');
    assert.equal(again.refreshToken, res.refreshToken);
    ok(await me(again.accessToken), 'seller session version carried over');
});

test('an app that ignores the new token keeps working and is renewed only once', async () => {
    const login = await sellerLogin();
    const old = await ageRefreshToken(login.refreshToken, 3 * DAY);
    const userId = (await m.RefreshToken.findOne({ token: old }).lean()).userId;

    ok(await refresh(old), 'first refresh');
    for (let i = 0; i < 3; i++) {
        const res = ok(await refresh(old), 'refresh with the old token');
        assert.equal(res.refreshToken, old, 'old token is handed back, not renewed again');
        ok(await me(res.accessToken), 'still signed in');
    }
    assert.equal(await m.RefreshToken.countDocuments({ userId }), 2);
});

test('two refreshes at the same moment mint a single new token', async () => {
    const login = await sellerLogin();
    const old = await ageRefreshToken(login.refreshToken, 2 * DAY);
    const userId = (await m.RefreshToken.findOne({ token: old }).lean()).userId;

    const results = await Promise.all([refresh(old), refresh(old), refresh(old)]);
    for (const r of results) assert.equal(r.status, 200);
    assert.equal(await m.RefreshToken.countDocuments({ userId }), 2);
});

test('a token issued before renewal shipped is renewed too', async () => {
    const login = await sellerLogin();
    const old = await ageRefreshToken(login.refreshToken, 2 * DAY, { legacy: true });

    const res = ok(await refresh(old), 'refresh');
    assert.notEqual(res.refreshToken, old);
    const [oldDoc, newDoc] = await Promise.all([
        m.RefreshToken.findOne({ token: old }).lean(),
        m.RefreshToken.findOne({ token: res.refreshToken }).lean(),
    ]);
    assert.ok(oldDoc.sessionId, 'old token is given a session id');
    assert.equal(newDoc.sessionId, oldDoc.sessionId);
});

test('logging out removes every token the device was given', async () => {
    const login = await sellerLogin();
    const old = await ageRefreshToken(login.refreshToken, 2 * DAY);
    const renewed = ok(await refresh(old), 'refresh').refreshToken;
    const userId = (await m.RefreshToken.findOne({ token: old }).lean()).userId;

    ok(await call('POST', '/auth/logout', { body: { refreshToken: renewed } }), 'logout');
    assert.equal(await m.RefreshToken.countDocuments({ userId }), 0);
    assert.equal((await refresh(old)).status, 401);
    assert.equal((await refresh(renewed)).status, 401);
});

test('logging out one device leaves another device of the same seller signed in', async () => {
    const phone = nextPhone();
    await db.collection('sellers').insertOne({
        sellerName: `Store ${phone}`, ownerPhone: phone, status: 'approved', approvedAt: new Date(), tokenVersion: 0,
    });
    const login = async () => {
        await m.Otp.findOneAndUpdate(
            { phone },
            { $set: { otp: '1234', expiresAt: new Date(Date.now() + 60_000), attempts: 0 } },
            { upsert: true },
        );
        return m.auth.verifySellerOtpAndLogin(phone, '1234', null, 'web');
    };
    const a = await login();
    const b = await login();

    ok(await call('POST', '/auth/logout', { body: { refreshToken: a.refreshToken } }), 'logout device A');
    ok(await refresh(b.refreshToken), 'device B can still refresh');
    ok(await me(b.accessToken), 'device B is still signed in');
});
