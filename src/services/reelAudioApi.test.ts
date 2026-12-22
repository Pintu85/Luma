import { describe, expect, it } from 'vitest';
import { buildExportAudio, defaultReelAudio, playLength, scriptFromScenes, type AudioItem, type ReelAudioSettings } from '@/services/reelAudioApi';
import { placeCues } from '@/components/reel/ReelSubtitlePanel';

const item = (ref: string, durationSeconds: number | null = 10): AudioItem => ({
  ref, source: ref.startsWith('music:') ? 'music' : 'voiceover', id: ref.split(':')[1], title: 'Track', artist: null, mood: null,
  durationSeconds, sizeBytes: 1000, previewUrl: 'https://example.test/a.mp3', previewNeedsAuth: false, previewExpiresAtUtc: null,
  provider: null, licenseName: null, licenseUrl: null, attribution: null, createdAtUtc: '2026-12-22T00:00:00Z',
});

describe('buildExportAudio', () => {
  it('returns nothing when no sound or subtitles are on, so export stays silent', () => {
    expect(buildExportAudio(defaultReelAudio(), 15, true)).toBeUndefined();
    const settings = defaultReelAudio();
    settings.voiceover = { ...settings.voiceover, item: item('asset:v1'), enabled: false };
    settings.subtitles = { ...settings.subtitles, enabled: false, cues: [{ start: 0, end: 2, text: 'Hi' }] };
    expect(buildExportAudio(settings, 15, false)).toBeUndefined();
  });

  it('ignores clip sound when the Reel has no clips', () => {
    const settings: ReelAudioSettings = { ...defaultReelAudio(), keepClipAudio: true };
    expect(buildExportAudio(settings, 15, false)).toBeUndefined();
    expect(buildExportAudio(settings, 15, true)?.keepClipAudio).toBe(true);
  });

  it('sends references and clamps values to what the server accepts', () => {
    const settings = defaultReelAudio();
    settings.voiceover = { ...settings.voiceover, item: item('asset:v1'), offset: 99, volume: 7, trimStart: -3, fadeIn: 50 };
    settings.music = { ...settings.music, item: item('music:m1'), trimStart: 2, trimEnd: 2.1, loop: true };
    const audio = buildExportAudio(settings, 15, false)!;
    expect(audio.voiceover).toMatchObject({ ref: 'asset:v1', offset: 14.9, volume: 2, trimStart: 0, fadeIn: 10, loop: false });
    // A trim end too close to the start is dropped rather than sent.
    expect(audio.music).toMatchObject({ ref: 'music:m1', trimStart: 2, trimEnd: null, loop: true });
    expect(audio.subtitles).toBeNull();
  });

  it('keeps only usable subtitle lines', () => {
    const settings = defaultReelAudio();
    settings.subtitles = {
      ...settings.subtitles,
      enabled: true,
      cues: [{ start: 0, end: 2, text: 'Hello' }, { start: 3, end: 2, text: 'Backwards' }, { start: 4, end: 5, text: '  ' }, { start: 20, end: 21, text: 'Too late' }],
    };
    expect(buildExportAudio(settings, 15, false)?.subtitles?.cues).toEqual([{ start: 0, end: 2, text: 'Hello' }]);
  });
});

describe('timeline helpers', () => {
  it('computes how long a track plays inside the Reel', () => {
    const base = defaultReelAudio().voiceover;
    expect(playLength({ ...base, item: item('asset:v', 6) }, 15)).toBe(6);
    expect(playLength({ ...base, item: item('asset:v', 6), offset: 12 }, 15)).toBe(3);
    expect(playLength({ ...base, item: item('asset:v', 6), trimStart: 1, trimEnd: 3 }, 15)).toBe(2);
    expect(playLength({ ...base, item: item('music:m', 4), loop: true, offset: 5 }, 15)).toBe(10);
    expect(playLength({ ...base, item: null }, 15)).toBe(0);
  });

  it('shifts transcribed cues onto the Reel and drops what falls outside', () => {
    const cues = [{ start: 0, end: 1.5, text: 'A' }, { start: 1.5, end: 4, text: 'B' }, { start: 9, end: 12, text: 'C' }];
    expect(placeCues(cues, 2, 10)).toEqual([{ start: 2, end: 3.5, text: 'A' }, { start: 3.5, end: 6, text: 'B' }]);
    expect(placeCues(cues, -1, 10)[0]).toEqual({ start: 0, end: 0.5, text: 'A' });
  });

  it('joins scene voiceover lines into one script', () => {
    expect(scriptFromScenes([{ voiceover: ' Hello. ' }, { voiceover: '' }, { voiceover: 'Visit us!' }])).toBe('Hello. Visit us!');
  });
});
