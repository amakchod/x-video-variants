# x-video-variants

A tiny command-line tool that shows you every file X (Twitter) actually stores for a post: each MP4 quality of a video, the single MP4 behind a "GIF", and the original-size photos.

I wrote it while building [FalconSave](https://falconsave.com), a free X video downloader, because I kept needing a quick way to check what X really serves before blaming my own code. The full story of what I learned is in this post: [How X (Twitter) actually stores videos and GIFs, and the bugs that taught me](https://dev.to/mohamed_ouhmad_08850b2944/how-x-twitter-actually-stores-videos-and-gifs-and-the-bugs-that-taught-me-2ahn).

No API key, no login, no dependencies. Node 18 or newer.

## Install

```bash
npm install -g github:amakchod/x-video-variants
```

Or run it straight from a clone:

```bash
git clone https://github.com/amakchod/x-video-variants.git
cd x-video-variants
node bin/x-variants.js <post URL>
```

## Usage

```bash
x-variants https://x.com/someone/status/1790000000000000000
```

Example output for a vertical phone video:

```
@someone / 1790000000000000000

[1] video, 720x1280, ratio 9:16, 14.5 s
    720p   720x1280   2176 kbps  https://video.twimg.com/.../720x1280/c.mp4
    480p   480x852    950 kbps   https://video.twimg.com/.../480x852/b.mp4
    320p   320x568    632 kbps   https://video.twimg.com/.../320x568/a.mp4
    HLS playlist (audio is a separate stream): https://video.twimg.com/.../a.m3u8
```

Add `--json` if you want to pipe the result into something else:

```bash
x-variants 1790000000000000000 --json
```

You can also use it as a library:

```js
import { fetchPost, summarize } from 'x-video-variants';

const raw = await fetchPost('1790000000000000000');
const { media } = summarize(raw);
console.log(media[0].mp4[0].url); // highest bitrate MP4
```

## Things this tool makes obvious

**Qualities are labelled by the short side.** A vertical 720x1280 video is 720p, not 1280p. A lot of download sites print the long side and end up promising "1280p" for a normal phone clip.

**GIFs are not GIFs.** X converts every uploaded GIF into one silent MP4 (`tweet_video/...mp4`). There is no .gif file on their servers. If you need a real .gif you have to convert it yourself, and the result is usually several times larger than the MP4.

**The progressive MP4s already have sound.** The HLS playlist splits audio into a separate rendition, so if you only download the video segments you get a silent file. The MP4 variants listed here are already muxed and play as they are.

**Photos have an original.** Adding `name=orig` to a pbs.twimg.com URL returns the file at the size it was uploaded, instead of the resized copy shown in the timeline.

**Quoted posts are separate.** Media inside a quoted post is listed under "Quoted post", because it belongs to a different post id.

## Limits

- It reads the public data used by embedded tweets. Private accounts, deleted posts and some age-restricted posts return nothing.
- Live broadcasts and Spaces are not covered.
- X can change this endpoint at any time. If it stops working, open an issue.

## Just want to download a video?

If you only want the file and not the technical details, [FalconSave](https://falconsave.com) does it in the browser: paste the link, pick a quality, save. It also has a [GIF downloader](https://falconsave.com/twitter-gif-downloader) that gives you both the original MP4 and a real .gif.

## Tests

```bash
npm test
```

The tests use a saved response, so they run offline.

## License

MIT
