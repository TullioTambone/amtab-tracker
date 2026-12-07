import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectPlatform, shouldShowInstall, SNOOZE_DAYS, iosBrowserCanInstall } from './install.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPAD_DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

const base = { standalone: false, installed: false, never: false, visits: 2, dismissedAt: null, now: Date.UTC(2026, 11, 7), platform: 'other', canPrompt: true };

test('piattaforma: iPhone, iPad "desktop" e Android', () => {
  assert.equal(detectPlatform(IPHONE, 5), 'ios');
  assert.equal(detectPlatform(IPAD_DESKTOP, 5), 'ios');
  assert.equal(detectPlatform(IPAD_DESKTOP, 0), 'other'); // Mac vero
  assert.equal(detectPlatform(ANDROID, 5), 'other');
});

test('iOS: niente proposta nei browser interni delle app', () => {
  assert.equal(iosBrowserCanInstall(IPHONE), true);
  assert.equal(iosBrowserCanInstall(IPHONE + ' Instagram 300.0'), false);
});

test('si mostra già alla prima apertura', () => {
  assert.equal(shouldShowInstall({ ...base, visits: 0 }), false);
  assert.equal(shouldShowInstall({ ...base, visits: 1 }), true);
});

test('mai se già installata o rifiutata per sempre', () => {
  assert.equal(shouldShowInstall({ ...base, standalone: true }), false);
  assert.equal(shouldShowInstall({ ...base, installed: true }), false);
  assert.equal(shouldShowInstall({ ...base, never: true }), false);
});

test('Android/Chrome: solo se il browser offre il prompt', () => {
  assert.equal(shouldShowInstall({ ...base, canPrompt: false }), false);
});

test('iOS: istruzioni anche senza prompt', () => {
  assert.equal(shouldShowInstall({ ...base, platform: 'ios', canPrompt: false }), true);
  assert.equal(shouldShowInstall({ ...base, platform: 'ios', canPrompt: false, iosCanInstall: false }), false);
});

test('"Non ora" la nasconde per qualche giorno', () => {
  const day = 24 * 3600_000;
  assert.equal(shouldShowInstall({ ...base, dismissedAt: base.now - day }), false);
  assert.equal(shouldShowInstall({ ...base, dismissedAt: base.now - (SNOOZE_DAYS + 1) * day }), true);
});
