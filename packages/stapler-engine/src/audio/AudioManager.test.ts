import { describe, expect, it } from 'vitest';
import { SfxConcurrencyLimiter, resolveAudioCandidateUrls } from './AudioManager';

describe('SfxConcurrencyLimiter', () => {
  it('enforces maxConcurrent cap, queues overflow, drops stale queued requests, and steals for high priority', () => {
    const limiter = new SfxConcurrencyLimiter({
      maxConcurrent: 2,
      maxQueueSize: 2,
      staleAfterMs: 150,
    });

    const first = limiter.requestPlay('step_1', 100);
    const second = limiter.requestPlay('step_2', 110);
    expect(first.status).toBe('play');
    expect(second.status).toBe('play');
    expect(limiter.getActiveCount()).toBe(2);

    // 3rd normal-priority sound queues instead of exceeding cap
    expect(limiter.requestPlay('stale_click', 120).status).toBe('queued');
    expect(limiter.requestPlay('fresh_click', 250).status).toBe('queued');
    expect(limiter.getQueuedCount()).toBe(2);

    // Release at t=300ms: 'stale_click' (age 180ms > 150ms) is dropped; 'fresh_click' (age 50ms) plays
    const firstId = first.status === 'play' ? first.instanceId : -1;
    const dequeued = limiter.release(firstId, 300);
    expect(dequeued?.soundId).toBe('fresh_click');
    expect(limiter.getActiveCount()).toBe(2);

    // High-priority SFX steals the oldest active slot instead of queueing
    const high = limiter.requestPlay('ui_alert', 310, 1);
    expect(high.status).toBe('play');
    if (high.status === 'play') {
      expect(high.stolenInstanceId).toBeDefined();
    }
    expect(limiter.getActiveCount()).toBe(2);
  });

  it('resolves audio format candidates with preferred format first and portable ogg/wav fallbacks', () => {
    const entry = {
      kind: 'bgm' as const,
      opus: '/audio/theme.opus',
      ogg: '/audio/theme.ogg',
      mp3: '/audio/theme.mp3',
      wav: '/audio/theme.wav',
    };

    expect(resolveAudioCandidateUrls(entry, 'opus')).toEqual([
      '/audio/theme.opus',
      '/audio/theme.ogg',
      '/audio/theme.mp3',
      '/audio/theme.wav',
    ]);
    expect(resolveAudioCandidateUrls(entry, 'ogg')).toEqual([
      '/audio/theme.ogg',
      '/audio/theme.opus',
      '/audio/theme.mp3',
      '/audio/theme.wav',
    ]);
    expect(resolveAudioCandidateUrls({ kind: 'sfx', ogg: '/audio/click.ogg' }, 'opus')).toEqual([
      '/audio/click.ogg',
    ]);
    // Deduplicates identical URLs across fields
    expect(
      resolveAudioCandidateUrls(
        { kind: 'sfx', opus: '/audio/shared.ogg', ogg: '/audio/shared.ogg', mp3: '/audio/shared.mp3' },
        'opus',
      ),
    ).toEqual(['/audio/shared.ogg', '/audio/shared.mp3']);
  });

  it('drops overflow when maxQueueSize is 0, protects higher-priority active SFX, and resets on clear()', () => {
    const limiter = new SfxConcurrencyLimiter({ maxConcurrent: 1, maxQueueSize: 0 });
    expect(limiter.requestPlay('boss_hit', 100, 5).status).toBe('play');

    // Lower priority cannot steal higher-priority active slot and drops when queue is 0
    expect(limiter.requestPlay('footstep', 110, 1).status).toBe('dropped');
    expect(limiter.getActiveCount()).toBe(1);

    limiter.clear();
    expect(limiter.getActiveCount()).toBe(0);
    expect(limiter.getQueuedCount()).toBe(0);
  });
});
