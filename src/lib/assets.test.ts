import assert from 'node:assert/strict';
import test from 'node:test';
import { apiUrl, appAssetUrl, normalizeBasePath } from './assets';

test('normalizeBasePath handles root and subpath values cleanly', () => {
  assert.equal(normalizeBasePath(undefined), '/');
  assert.equal(normalizeBasePath(''), '/');
  assert.equal(normalizeBasePath('/'), '/');
  assert.equal(normalizeBasePath('/KLBO'), '/KLBO/');
  assert.equal(normalizeBasePath('KLBO/'), '/KLBO/');
  assert.equal(normalizeBasePath('/KLBO/'), '/KLBO/');
});

test('appAssetUrl preserves root deployment and prefixes GitHub Pages subpaths', () => {
  assert.equal(
    appAssetUrl('/assets/klba-editor-signature.png', '/'),
    '/assets/klba-editor-signature.png'
  );
  assert.equal(
    appAssetUrl('/assets/klba-editor-signature.png', '/KLBO/'),
    '/KLBO/assets/klba-editor-signature.png'
  );
  assert.equal(
    appAssetUrl('/src/assets/images/klba_hero_dairy_1798083196247.jpg', '/KLBO/'),
    '/KLBO/src/assets/images/klba_hero_dairy_1798083196247.jpg'
  );
  assert.equal(
    appAssetUrl('https://example.com/logo.png', '/KLBO/'),
    'https://example.com/logo.png'
  );
  assert.equal(
    appAssetUrl('data:image/png;base64,AAA', '/KLBO/'),
    'data:image/png;base64,AAA'
  );
});

test('apiUrl keeps relative /api paths by default and applies optional VITE_API_BASE_URL', () => {
  assert.equal(apiUrl('/api/health', ''), '/api/health');
  assert.equal(apiUrl('/api/auth/login', 'https://klba-api.example.com/'), 'https://klba-api.example.com/api/auth/login');
  assert.equal(apiUrl('api/health', 'https://klba-api.example.com'), 'https://klba-api.example.com/api/health');
});
