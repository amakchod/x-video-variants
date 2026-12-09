import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePostId, sizeFromUrl, labelFor, summarize, tokenFor, fetchPost } from '../src/lib.js';

test('parsePostId reads common link shapes', () => {
  assert.equal(parsePostId('https://x.com/user/status/1790000000000000000'), '1790000000000000000');
  assert.equal(parsePostId('https://twitter.com/user/status/1790000000000000000?s=20'), '1790000000000000000');
  assert.equal(parsePostId('https://mobile.twitter.com/i/web/status/1790000000000000000'), '1790000000000000000');
  assert.equal(parsePostId('1790000000000000000'), '1790000000000000000');
  assert.equal(parsePostId('https://x.com/user'), null);
  assert.equal(parsePostId(undefined), null);
});

test('labels use the short side, so vertical video is not mislabelled', () => {
  assert.equal(labelFor({ width: 1280, height: 720 }), '720p');
  assert.equal(labelFor({ width: 720, height: 1280 }), '720p');
  assert.equal(labelFor({ width: 1080, height: 1920 }), '1080p');
  assert.equal(labelFor(null), 'unknown');
});

test('sizeFromUrl reads the size segment', () => {
  assert.deepEqual(
    sizeFromUrl('https://video.twimg.com/ext_tw_video/1/pu/vid/avc1/720x1280/abc.mp4?tag=12'),
    { width: 720, height: 1280 },
  );
  assert.equal(sizeFromUrl('https://video.twimg.com/tweet_video/abc.mp4'), null);
});

test('tokenFor gives a short alphanumeric token', () => {
  const t = tokenFor('1790000000000000000');
  assert.match(t, /^[0-9a-z]+$/);
  assert.ok(t.length > 3);
});

const fixture = {
  id_str: '1790000000000000000',
  user: { screen_name: 'example' },
  mediaDetails: [
    {
      type: 'video',
      original_info: { width: 720, height: 1280 },
      video_info: {
        aspect_ratio: [9, 16],
        duration_millis: 14500,
        variants: [
          { content_type: 'application/x-mpegURL', url: 'https://video.twimg.com/x/pl/a.m3u8' },
          { bitrate: 632000, content_type: 'video/mp4', url: 'https://video.twimg.com/x/vid/avc1/320x568/a.mp4' },
          { bitrate: 2176000, content_type: 'video/mp4', url: 'https://video.twimg.com/x/vid/avc1/720x1280/c.mp4' },
          { bitrate: 950000, content_type: 'video/mp4', url: 'https://video.twimg.com/x/vid/avc1/480x852/b.mp4' },
        ],
      },
    },
    {
      type: 'animated_gif',
      original_info: { width: 498, height: 280 },
      video_info: {
        aspect_ratio: [249, 140],
        variants: [{ bitrate: 0, content_type: 'video/mp4', url: 'https://video.twimg.com/tweet_video/g.mp4' }],
      },
    },
    {
      type: 'photo',
      media_url_https: 'https://pbs.twimg.com/media/ABC123.jpg',
      original_info: { width: 4032, height: 3024 },
    },
  ],
};

test('summarize sorts MP4 variants and keeps HLS apart', () => {
  const s = summarize(fixture);
  assert.equal(s.author, 'example');
  const [video, gif, photo] = s.media;

  assert.equal(video.type, 'video');
  assert.deepEqual(video.mp4.map((v) => v.label), ['720p', '480p', '320p']);
  assert.equal(video.hls, 'https://video.twimg.com/x/pl/a.m3u8');
  assert.equal(video.aspectRatio, '9:16');

  assert.equal(gif.type, 'gif');
  assert.equal(gif.mp4.length, 1);
  assert.equal(gif.mp4[0].label, '280p');
  assert.ok(gif.note.includes('silent MP4'));

  assert.equal(photo.type, 'photo');
  assert.equal(photo.url, 'https://pbs.twimg.com/media/ABC123?format=jpg&name=orig');
});

test('summarize handles quoted posts and tombstones', () => {
  const s = summarize({ ...fixture, quoted_tweet: { mediaDetails: [fixture.mediaDetails[2]] } });
  assert.equal(s.quoted.media[0].type, 'photo');
  assert.equal(summarize({ __typename: 'TweetTombstone' }).unavailable, true);
});

test('fetchPost returns null on 404 and parses JSON otherwise', async () => {
  const notFound = async () => ({ status: 404, ok: false, text: async () => '' });
  assert.equal(await fetchPost('1', { fetchImpl: notFound }), null);

  let calledWith = '';
  const ok = async (url) => {
    calledWith = url;
    return { status: 200, ok: true, text: async () => JSON.stringify(fixture) };
  };
  const raw = await fetchPost('1790000000000000000', { fetchImpl: ok });
  assert.equal(raw.id_str, '1790000000000000000');
  assert.ok(calledWith.includes('token='));
});
