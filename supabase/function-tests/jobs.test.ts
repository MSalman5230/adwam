import assert from 'node:assert/strict';
import { sendExpoPushes, type PushMessage } from '../functions/_lib/expo-push.ts';
import {
  ForecastError, forecastFailureMatters, getForecast, lastingFailure, planForecast,
} from '../functions/weather-tick/forecast.ts';
import { simulateLocalRain, withLocalInstall } from './local-install.ts';
import forecastFixture from './fixtures/open-meteo-berlin.json' with { type: 'json' };
import ticketsFixture from './fixtures/expo-tickets.json' with { type: 'json' };

Deno.test('the recorded forecast yields rain events and a faster fetch', async () => {
  const area = { id: '525:134', latitude: 52.5, longitude: 13.4, lease: '' };
  const thresholds = { dryDays: 7, heavyRainMmPerHour: 7.6, windCardKmh: 60, windPushKmh: 75 };
  const forecast = await getForecast(area, thresholds, (input) => {
    const url = new URL(String(input));
    assert.equal(url.searchParams.get('past_hours'), '172');
    assert.equal(url.searchParams.get('timeformat'), 'unixtime');
    return Promise.resolve(Response.json(forecastFixture));
  });
  assert.equal(forecast.hourly.cloud_cover?.length, forecast.hourly.time.length);
  const plan = planForecast(forecast, area, thresholds, Date.parse('2026-11-22T00:00:00Z'));
  assert.deepEqual(plan.events.map((event) => event.kind), ['rain-start', 'rain-stop']);
  assert.equal(plan.nextFetch, '2026-11-22T00:30:00.000Z');
});

Deno.test('a failed forecast request names a fixed reason', async () => {
  const area = { id: '525:134', latitude: 52.5, longitude: 13.4, lease: '' };
  const thresholds = { dryDays: 7, heavyRainMmPerHour: 7.6, windCardKmh: 60, windPushKmh: 75 };
  const cases: [string, () => Promise<Response>][] = [
    ['timed out', () => Promise.reject(new DOMException('Signal timed out.', 'TimeoutError'))],
    ['unreachable', () => Promise.reject(new TypeError('error sending request'))],
    ['rate limited', () => Promise.resolve(Response.json({ error: true }, { status: 429 }))],
    ['server error', () => Promise.resolve(new Response('Bad gateway', { status: 502 }))],
    ['rejected', () => Promise.resolve(Response.json({ error: true }, { status: 400 }))],
    ['invalid response', () => Promise.resolve(new Response('<html>', { status: 200 }))],
    ['invalid response', () => Promise.resolve(Response.json({ ...forecastFixture, minutely_15: null }))],
  ];
  for (const [reason, request] of cases) {
    await assert.rejects(getForecast(area, thresholds, request), (error) => {
      assert.ok(error instanceof ForecastError);
      assert.equal(error.reason, reason);
      return true;
    });
  }
});

Deno.test('a passing forecast failure matters only once the stored forecast is old', () => {
  const now = Date.parse('2026-12-07T08:30:00Z');
  assert.equal(forecastFailureMatters('timed out', '2026-12-07T06:00:00Z', now), false);
  assert.equal(forecastFailureMatters('server error', '2026-12-07T04:30:00Z', now), false);
  assert.equal(forecastFailureMatters('rate limited', '2026-12-07T04:29:59Z', now), true);
  assert.equal(forecastFailureMatters('unreachable', null, now), true);
  assert.equal(forecastFailureMatters('rejected', '2026-12-07T08:00:00Z', now), true);
  assert.equal(forecastFailureMatters('invalid response', '2026-12-07T08:00:00Z', now), true);
});

Deno.test('only a rejected request or a changed reply is a lasting failure', () => {
  assert.deepEqual(
    (['timed out', 'unreachable', 'rate limited', 'server error', 'rejected', 'invalid response'] as const)
      .filter(lastingFailure),
    ['rejected', 'invalid response'],
  );
});

const message: PushMessage = {
  to: 'ExponentPushToken[localFixture]', title: 'Preview test', body: 'Test notification',
  channelId: 'weather', priority: 'high', sound: 'default', data: { kind: 'adwam-server-v1', link: '/item/rain' },
};

Deno.test('Expo tickets preserve batch order and identify the rejected token', async () => {
  const messages = [message, { ...message, channelId: 'corrections-silent' as const, sound: null }];
  const outcomes = await sendExpoPushes(messages, 'local-fixture', async (input, init) => {
    const request = new Request(input, init as RequestInit);
    assert.equal(request.url, 'https://exp.host/--/api/v2/push/send');
    assert.equal(request.headers.get('Authorization'), 'Bearer local-fixture');
    assert.deepEqual(await request.json(), messages);
    return Promise.resolve(Response.json(ticketsFixture));
  });
  assert.deepEqual(outcomes, [{ receipt_id: ticketsFixture.data[0].id }, { code: 'DeviceNotRegistered' }]);
});

Deno.test('Expo throttling can retry and a lost response stays unconfirmed', async () => {
  const rateLimit = await sendExpoPushes([message], 'local-fixture', () =>
    Promise.resolve(new Response(null, { status: 429, headers: { 'Retry-After': '120' } })));
  const lost = await sendExpoPushes([message], 'local-fixture', () => Promise.reject(new Error('Timed out')));
  assert.deepEqual(rateLimit, [{ code: 'ExpoBusy', retry_seconds: 120 }]);
  assert.deepEqual(lost, [{ code: 'DeliveryUnknown' }]);
});

Deno.test('local anonymous install sees its simulated rain card and one queued push', async () => {
  assert.deepEqual(await simulateLocalRain(), { card: true, reusedEvent: true, queued: 1 });
});

Deno.test('forgetting the local install removes its Auth user and invalidates its refresh token', async () => {
  await withLocalInstall(async ({ app, service, id }) => {
    const receipt = await app.rpc('forget_me_v1');
    assert.equal(receipt.error, null);

    const user = await service.auth.admin.getUserById(id);
    assert.equal(user.error?.status, 404);

    const refreshed = await app.auth.refreshSession();
    assert.equal(refreshed.data.session, null);
    assert.ok(refreshed.error);
  });
});
