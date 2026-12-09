// Small helpers for reading the media variants X (Twitter) attaches to a post.
// No dependencies. Uses the same public syndication endpoint that embedded
// tweets use, so no API key or login is needed.

const SYNDICATION_URL = 'https://cdn.syndication.twimg.com/tweet-result';

/**
 * Pull the numeric post id out of a URL or return it as-is if it is already an id.
 * Accepts x.com, twitter.com, mobile.twitter.com, fxtwitter-style links, etc.
 */
export function parsePostId(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (/^\d{5,25}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/\/status(?:es)?\/(\d{5,25})/i);
  return match ? match[1] : null;
}

/**
 * The syndication endpoint expects a token derived from the id.
 * This is the same formula the official embed widget uses.
 */
export function tokenFor(id) {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
}

/** Read "1280x720" out of a video.twimg.com URL. */
export function sizeFromUrl(url) {
  const match = String(url).match(/\/(\d{2,5})x(\d{2,5})\//);
  if (!match) return null;
  return { width: Number(match[1]), height: Number(match[2]) };
}

/**
 * Label a size by its short side. A vertical 720x1280 video is "720p",
 * not "1280p". Most download sites get this wrong for phone videos.
 */
export function labelFor(size) {
  if (!size) return 'unknown';
  return `${Math.min(size.width, size.height)}p`;
}

function describeVideo(media) {
  const info = media.video_info || {};
  const variants = Array.isArray(info.variants) ? info.variants : [];

  const mp4 = variants
    .filter((v) => v && v.content_type === 'video/mp4' && v.url)
    .map((v) => {
      // GIF URLs carry no size segment; fall back to the original dimensions.
      const size =
        sizeFromUrl(v.url) ||
        (media.original_info && media.original_info.width
          ? { width: media.original_info.width, height: media.original_info.height }
          : null);
      return {
        label: labelFor(size),
        width: size ? size.width : null,
        height: size ? size.height : null,
        bitrate: typeof v.bitrate === 'number' ? v.bitrate : null,
        url: v.url,
      };
    })
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

  const hls = variants.find((v) => v && v.content_type === 'application/x-mpegURL');

  return {
    type: media.type === 'animated_gif' ? 'gif' : 'video',
    durationMs: typeof info.duration_millis === 'number' ? info.duration_millis : null,
    aspectRatio: Array.isArray(info.aspect_ratio) ? info.aspect_ratio.join(':') : null,
    original:
      media.original_info && media.original_info.width
        ? { width: media.original_info.width, height: media.original_info.height }
        : null,
    // GIFs on X are stored as one silent MP4. There is no real .gif on the server.
    note:
      media.type === 'animated_gif'
        ? 'Stored by X as a silent MP4. Convert it yourself if you need a .gif file.'
        : null,
    mp4,
    hls: hls ? hls.url : null,
  };
}

function describePhoto(media) {
  const base = media.media_url_https || '';
  // Asking for name=orig returns the file as it was uploaded, not the resized copy.
  const m = base.match(/^(.*)\.(jpg|jpeg|png|webp)$/i);
  const orig = m ? `${m[1]}?format=${m[2].toLowerCase()}&name=orig` : base;
  return {
    type: 'photo',
    original:
      media.original_info && media.original_info.width
        ? { width: media.original_info.width, height: media.original_info.height }
        : null,
    url: orig,
  };
}

/** Turn a raw syndication response into a short, readable summary. */
export function summarize(result) {
  if (!result || typeof result !== 'object') return { media: [], quoted: null };
  if (result.__typename === 'TweetTombstone') {
    return { unavailable: true, media: [], quoted: null };
  }

  const list = Array.isArray(result.mediaDetails) ? result.mediaDetails : [];
  const media = list.map((m) =>
    m.type === 'photo' ? describePhoto(m) : describeVideo(m),
  );

  const quoted =
    result.quoted_tweet && Array.isArray(result.quoted_tweet.mediaDetails)
      ? summarize(result.quoted_tweet)
      : null;

  return {
    id: result.id_str || null,
    author: result.user ? result.user.screen_name : null,
    media,
    quoted,
  };
}

/** Fetch the public data for one post. Returns null if X says it does not exist. */
export async function fetchPost(id, { fetchImpl = globalThis.fetch, signal } = {}) {
  if (!fetchImpl) throw new Error('fetch is not available. Use Node 18 or newer.');
  const url = `${SYNDICATION_URL}?id=${encodeURIComponent(id)}&token=${tokenFor(id)}&lang=en`;
  const res = await fetchImpl(url, {
    signal,
    headers: { 'user-agent': 'x-video-variants (+https://github.com)' },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`X answered with HTTP ${res.status}`);
  const text = await res.text();
  if (!text) return null;
  return JSON.parse(text);
}
