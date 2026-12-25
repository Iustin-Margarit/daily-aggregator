import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { effectiveRetention, formatMegabytes, SHORT_RETENTION_DAYS } from '../lib/ingestion/retention';
import { getAutoRefreshMinutes, getCronIntervalMinutes } from '../lib/env';

const MB = 1024 * 1024;

describe('effectiveRetention', () => {
  it('keeps the configured days while the database is small', () => {
    assert.deepEqual(effectiveRetention(30, 28 * MB), { days: 30, shortened: false });
    assert.deepEqual(effectiveRetention(30, 300 * MB), { days: 30, shortened: false });
  });
  it('keeps fewer days once it is over 300 MB', () => {
    assert.deepEqual(effectiveRetention(30, 301 * MB), { days: SHORT_RETENTION_DAYS, shortened: true });
    assert.deepEqual(effectiveRetention(30, 480 * MB), { days: SHORT_RETENTION_DAYS, shortened: true });
  });
  it('never lengthens a retention that is already short', () => {
    assert.deepEqual(effectiveRetention(7, 400 * MB), { days: 7, shortened: false });
    assert.deepEqual(effectiveRetention(14, 400 * MB), { days: 14, shortened: false });
  });
  it('uses the configured days when the size is unknown', () => {
    assert.deepEqual(effectiveRetention(30, null), { days: 30, shortened: false });
  });
});

describe('formatMegabytes', () => {
  it('prints a short size', () => {
    assert.equal(formatMegabytes(28.4 * MB), '28 MB');
    assert.equal(formatMegabytes(5.55 * MB), '5.5 MB');
  });
});

describe('how often the news is fetched', () => {
  const ask = (value: string | undefined) => {
    const before = process.env.INGESTION_INTERVAL_MINUTES;
    if (value === undefined) delete process.env.INGESTION_INTERVAL_MINUTES;
    else process.env.INGESTION_INTERVAL_MINUTES = value;
    const answer = [getAutoRefreshMinutes(), getCronIntervalMinutes()];
    if (before === undefined) delete process.env.INGESTION_INTERVAL_MINUTES;
    else process.env.INGESTION_INTERVAL_MINUTES = before;
    return answer;
  };

  it('is every four hours unless told otherwise, also for a cron service that calls more often', () => {
    assert.deepEqual(ask(undefined), [240, 230]);
    assert.deepEqual(ask('nonsense'), [240, 230]);
    assert.deepEqual(ask('60'), [60, 50]);
    assert.deepEqual(ask('0'), [0, 230], 'visits fetch nothing; a scheduled fetch still keeps its distance');
  });
});
