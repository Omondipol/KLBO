import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearIpGeoCache,
  formatIpLocationLabel,
  isPrivateOrLoopbackIp,
  normalizeIpAddress,
  pickClientIpFromHeaders,
  resolveIpLocation,
} from './ipGeo';

test('normalizeIpAddress strips ports, IPv4-mapped prefixes, and rejects invalid strings', () => {
  assert.equal(normalizeIpAddress('41.90.64.1'), '41.90.64.1');
  assert.equal(normalizeIpAddress('41.90.64.1:54321'), '41.90.64.1');
  assert.equal(normalizeIpAddress('::ffff:41.90.64.1'), '41.90.64.1');
  assert.equal(normalizeIpAddress('[2001:db8::1]:443'), '2001:db8::1');
  assert.equal(normalizeIpAddress('::1'), '::1');
  assert.equal(normalizeIpAddress('not-an-ip/../../etc'), '');
  assert.equal(normalizeIpAddress(''), '');
});

test('isPrivateOrLoopbackIp identifies local and RFC1918 addresses accurately', () => {
  assert.equal(isPrivateOrLoopbackIp('127.0.0.1'), true);
  assert.equal(isPrivateOrLoopbackIp('::1'), true);
  assert.equal(isPrivateOrLoopbackIp('10.20.1.5'), true);
  assert.equal(isPrivateOrLoopbackIp('192.168.1.10'), true);
  assert.equal(isPrivateOrLoopbackIp('172.16.0.1'), true);
  assert.equal(isPrivateOrLoopbackIp('172.32.0.1'), false);
  assert.equal(isPrivateOrLoopbackIp('41.90.64.1'), false);
  assert.equal(isPrivateOrLoopbackIp('102.68.79.10'), false);
});

test('pickClientIpFromHeaders selects first public IP from proxy headers', () => {
  assert.equal(
    pickClientIpFromHeaders({ 'x-forwarded-for': '10.0.0.2, 41.90.64.1, 172.16.0.4' }, '127.0.0.1'),
    '41.90.64.1'
  );
  assert.equal(
    pickClientIpFromHeaders({ forwarded: 'for="[102.68.79.10]:8080";proto=https' }, '127.0.0.1'),
    '102.68.79.10'
  );
  assert.equal(pickClientIpFromHeaders({}, '::ffff:127.0.0.1'), '127.0.0.1');
});

test('formatIpLocationLabel deduplicates repeated city/region names', () => {
  assert.equal(
    formatIpLocationLabel({ city: 'Nairobi', region: 'Nairobi County', country: 'Kenya' }),
    'Nairobi, Kenya'
  );
  assert.equal(
    formatIpLocationLabel({ city: 'Nakuru', region: 'Nakuru', country: 'Kenya' }),
    'Nakuru, Kenya'
  );
  assert.equal(
    formatIpLocationLabel({ city: 'Sabatia', region: 'Vihiga', country: 'Kenya' }),
    'Sabatia, Vihiga, Kenya'
  );
});

test('resolveIpLocation handles loopback, public lookup with fallback, and caching', async () => {
  clearIpGeoCache();

  const localRes = await resolveIpLocation('::ffff:127.0.0.1');
  assert.equal(localRes.isLocal, true);
  assert.equal(localRes.label, 'Localhost (127.0.0.1)');

  let fetchCalls = 0;
  const mockFetcher = async (url: string) => {
    fetchCalls += 1;
    if (url.includes('ipwho.is')) {
      return {
        ok: true,
        json: async () => ({
          success: true,
          city: 'Nakuru',
          region: 'Nakuru County',
          country: 'Kenya',
          country_code: 'KE',
          latitude: -0.3031,
          longitude: 36.08,
          connection: { isp: 'Safaricom Limited' },
          timezone: { id: 'Africa/Nairobi' },
        }),
      };
    }
    return { ok: false, json: async () => ({}) };
  };

  const first = await resolveIpLocation('41.90.64.99', { fetcher: mockFetcher });
  assert.equal(first.isLocal, false);
  assert.equal(first.city, 'Nakuru');
  assert.equal(first.country, 'Kenya');
  assert.equal(first.label, 'Nakuru, Kenya');
  assert.equal(first.isp, 'Safaricom Limited');
  assert.equal(fetchCalls, 1);

  // Second call should hit cache without another network request
  const cached = await resolveIpLocation('41.90.64.99', { fetcher: mockFetcher });
  assert.equal(cached.label, 'Nakuru, Kenya');
  assert.equal(fetchCalls, 1);
});
