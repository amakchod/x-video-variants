#!/usr/bin/env node
import { parsePostId, fetchPost, summarize } from '../src/lib.js';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const input = args.find((a) => !a.startsWith('--'));

if (!input || args.includes('--help') || args.includes('-h')) {
  console.log(`Usage: x-variants <post URL or id> [--json]

Lists every video, GIF and photo file X stores for a post,
with the real resolution of each one.

Examples:
  x-variants https://x.com/NASA/status/1234567890123456789
  x-variants 1234567890123456789 --json`);
  process.exit(input ? 0 : 1);
}

const id = parsePostId(input);
if (!id) {
  console.error('That does not look like a post link. It should contain /status/ followed by a number.');
  process.exit(1);
}

function kbps(bitrate) {
  return bitrate ? `${Math.round(bitrate / 1000)} kbps` : '-';
}

function seconds(ms) {
  return ms ? `${(ms / 1000).toFixed(1)} s` : '-';
}

function printBlock(summary, indent = '') {
  if (summary.unavailable) {
    console.log(`${indent}This post is unavailable (deleted, private or age-restricted).`);
    return;
  }
  if (!summary.media.length) {
    console.log(`${indent}No media attached to this post.`);
  }
  summary.media.forEach((m, i) => {
    const n = i + 1;
    if (m.type === 'photo') {
      const size = m.original ? `${m.original.width}x${m.original.height}` : 'size unknown';
      console.log(`${indent}[${n}] photo, ${size}`);
      console.log(`${indent}    ${m.url}`);
      return;
    }
    const head = [`[${n}] ${m.type}`];
    if (m.original) head.push(`${m.original.width}x${m.original.height}`);
    if (m.aspectRatio) head.push(`ratio ${m.aspectRatio}`);
    if (m.durationMs) head.push(seconds(m.durationMs));
    console.log(indent + head.join(', '));
    if (m.note) console.log(`${indent}    ${m.note}`);
    for (const v of m.mp4) {
      const size = v.width ? `${v.width}x${v.height}` : '?';
      console.log(`${indent}    ${v.label.padEnd(6)} ${size.padEnd(10)} ${kbps(v.bitrate).padEnd(10)} ${v.url}`);
    }
    if (m.hls) console.log(`${indent}    HLS playlist (audio is a separate stream): ${m.hls}`);
  });
  if (summary.quoted) {
    console.log(`${indent}Quoted post:`);
    printBlock(summary.quoted, indent + '  ');
  }
}

try {
  const raw = await fetchPost(id);
  if (!raw) {
    console.error('X returned nothing for this id. The post may be deleted or private.');
    process.exit(2);
  }
  const summary = summarize(raw);
  if (asJson) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    if (summary.author) console.log(`@${summary.author} / ${id}\n`);
    printBlock(summary);
  }
} catch (err) {
  console.error(`Could not read the post: ${err.message}`);
  process.exit(3);
}
