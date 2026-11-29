/**
 * On-device engine self-test.
 *
 * Everything except VisionCamera can be verified without a camera: reading the
 * 1.9 MB binary index out of an asset, expanding the compact catalogue,
 * constructing the Scanner, and running detection + matching at whatever speed
 * this phone manages. Those are the parts most likely to behave differently
 * from the desktop browser, so they get checked with real frames rather than
 * assumed to work.
 *
 * Dev only - the fixture is gitignored and this is called behind __DEV__.
 */

import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';

import {
  CANON_H,
  CANON_W,
  describe as describeCard,
  detectCard,
  rectify,
  rotate180,
  type Scanner,
} from '@bulksift/core';

import { isNativeAvailable, nativeDescriber, nativeStages } from '../modules/bulksift-detect';
import { toWorkGrid } from './frame';

const FRAMES_ASSET = require('../assets/dev/testframes.bin');
// Metro hands back the parsed object for .json requires.
const FRAMES_META = require('../assets/dev/testframes.json');

export interface SelfTestResult {
  total: number;
  correct: number;
  lines: string[];
}

function base64ToBytes(b64: string): Uint8Array {
  const table = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(256);
  for (let i = 0; i < table.length; i++) lookup[table.charCodeAt(i)] = i;
  let len = b64.length;
  while (len > 0 && b64[len - 1] === '=') len--;
  const out = new Uint8Array((len * 3) >> 2);
  let o = 0;
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < len; i++) {
    buffer = (buffer << 6) | lookup[b64.charCodeAt(i)];
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (buffer >> bits) & 0xff;
    }
  }
  return out;
}

export async function runSelfTest(scanner: Scanner): Promise<SelfTestResult> {
  const meta = FRAMES_META as {
    width: number;
    height: number;
    channels: 3 | 4;
    count: number;
    frames: Array<{ id: string; name: string; set: string }>;
  };

  const asset = Asset.fromModule(FRAMES_ASSET);
  await asset.downloadAsync();
  const bytes = base64ToBytes(
    await FileSystem.readAsStringAsync(asset.localUri as string, {
      encoding: FileSystem.EncodingType.Base64,
    }),
  );

  const frameBytes = meta.width * meta.height * meta.channels;
  const lines: string[] = [];
  let correct = 0;
  let tDetect = 0;
  let tHash = 0;
  let tSearch = 0;

  for (let i = 0; i < meta.count; i++) {
    const want = meta.frames[i];
    const view = new Uint8Array(bytes.buffer, i * frameBytes, frameBytes);
    const t0 = Date.now();
    const hit = scanner.identify(view, meta.width, meta.height, meta.channels);
    const ms = Date.now() - t0;

    if (!hit) {
      lines.push(`MISS  ${want.name} (${want.set})  no card found  ${ms} ms`);
      continue;
    }
    const ok = hit.card.i === want.id;
    if (ok) correct++;
    lines.push(
      `${ok ? 'OK  ' : 'WRONG'} ${hit.card.n} (${hit.card.S})` +
      `${ok ? '' : ` — expected ${want.name} (${want.set})`}` +
      `  $${hit.topMarket?.toFixed(2) ?? '—'}  d=${hit.distance}  ${ms} ms`,
    );

    // Repeat the same work stage by stage. Knowing whether the time is in
    // detection, hashing or the 20k-row scan is the difference between
    // optimising the right thing and guessing.
    let t = Date.now();
    const det = detectCard(view, meta.width, meta.height, { channels: meta.channels });
    tDetect += Date.now() - t;
    if (!det) continue;

    t = Date.now();
    const up = rectify(view, meta.width, meta.height, det.quad, CANON_W, CANON_H, meta.channels);
    const qa = describeCard(up);
    const qb = describeCard(rotate180(up, CANON_W, CANON_H));
    tHash += Date.now() - t;

    t = Date.now();
    scanner.searchFor(qa);
    scanner.searchFor(qb);
    tSearch += Date.now() - t;
  }

  const n = Math.max(meta.count, 1);
  lines.push(
    `stages: detect ${(tDetect / n).toFixed(0)} ms · ` +
    `rectify+hash ${(tHash / n).toFixed(0)} ms · ` +
    `search x2 ${(tSearch / n).toFixed(0)} ms`,
  );

  lines.push(...nativeCheck(bytes, meta, scanner));

  return { total: meta.count, correct, lines };
}

/**
 * The native core against the TypeScript, on this device.
 *
 * The desktop parity suite proves the C++ equals the TypeScript. It cannot
 * prove that a platform's glue hands the C++ the right memory - that a length
 * is in elements rather than bytes, that an output buffer is the caller's and
 * not a copy that is thrown away. Those mistakes do not crash; they return
 * plausible garbage. So the same frames go through both paths here and the
 * answers must be IDENTICAL: every cell of the work grid, the corners of the
 * card, and all 96 descriptor bytes. "Close" would mean the glue is wrong in a
 * way that happens to be small on four frames.
 *
 * The TypeScript side is `toWorkGrid`, the function the scan screen falls back
 * to when the module is missing - NOT the detector's own `downscale`. The first
 * version of this check compared against `downscale` and reported corners up to
 * 6.5 px apart on a correct build: the two build different grids (one samples
 * every second pixel, one averages them all), and the native core is a port of
 * the first.
 *
 * Written for the Android module, whose glue (JNI over direct buffers) shares
 * nothing with the iOS one. It runs on iOS too and should say the same thing.
 */
function nativeCheck(
  bytes: Uint8Array,
  meta: { width: number; height: number; channels: 3 | 4; count: number },
  scanner: Scanner,
): string[] {
  if (!isNativeAvailable) return ['native core: not linked - TypeScript only'];

  const { width, height, channels } = meta;
  const frameBytes = width * height * channels;
  const layout = {
    width,
    height,
    bytesPerRow: width * channels,
    bytesPerPixel: channels,
    rOff: 0,
    gOff: 1,
    bOff: 2,
  };

  const out: string[] = [];
  let same = 0;
  let tStages = 0;
  let tDescribe = 0;
  let tSearch = 0;
  let timed = 0;
  const REPEAT = 10;

  for (let i = 0; i < meta.count; i++) {
    const view = new Uint8Array(bytes.buffer, i * frameBytes, frameBytes);

    const ts = toWorkGrid(
      view,
      { pixelFormat: 'rgb-rgb-8-bit', width, height, bytesPerRow: width * channels },
      320,
    ).grid;
    const ref = detectCard(view, width, height, { channels, work: ts });
    const nat = nativeStages(view, layout, 320, 2, 0.004, 1.1);
    if (!ref || !nat) {
      out.push(`native frame ${i}: ${!nat ? 'native stages declined' : 'no card in the reference'}`);
      continue;
    }

    let gridOff = nat.grid.w === ts.w && nat.grid.h === ts.h && nat.grid.scale === ts.scale
      ? 0 : Infinity;
    if (gridOff === 0) {
      for (let k = 0; k < ts.gray.length; k++) {
        const d = Math.abs(nat.grid.gray[k] - ts.gray[k]);
        if (d > gridOff) gridOff = d;
      }
    }
    const got = detectCard(view, width, height, {
      channels,
      work: nat.grid,
      blobs: nat.components,
    });

    let quadOff = got ? 0 : Infinity;
    if (got) {
      for (let k = 0; k < 4; k++) {
        quadOff = Math.max(
          quadOff,
          Math.abs(got.quad[k].x - ref.quad[k].x),
          Math.abs(got.quad[k].y - ref.quad[k].y),
        );
      }
    }

    const want = describeCard(rectify(view, width, height, ref.quad, CANON_W, CANON_H, channels));
    const describer = nativeDescriber(view, layout);
    const read = describer ? describer(ref.quad, false) : null;
    let bits = read ? 0 : -1;
    if (read) {
      for (let b = 0; b < want.length; b++) {
        let x = want[b] ^ read.desc[b];
        while (x) { bits += x & 1; x >>= 1; }
      }
    }

    const ok = gridOff === 0 && quadOff === 0 && bits === 0;
    if (ok) same++;
    else {
      out.push(
        `native frame ${i}: grid off by ${gridOff}, quad off by ${quadOff} px, ` +
        `descriptor ${bits} bits apart`,
      );
    }

    if (describer && read) {
      let t = Date.now();
      for (let r = 0; r < REPEAT; r++) nativeStages(view, layout, 320, 2, 0.004, 1.1);
      tStages += Date.now() - t;
      t = Date.now();
      for (let r = 0; r < REPEAT; r++) describer(ref.quad, false);
      tDescribe += Date.now() - t;
      t = Date.now();
      for (let r = 0; r < REPEAT; r++) scanner.searchFor(read.desc);
      tSearch += Date.now() - t;
      timed += REPEAT;
    }
  }

  out.unshift(`native core: ${same}/${meta.count} frames identical to the TypeScript`);
  if (timed) {
    out.push(
      `native: stages ${(tStages / timed).toFixed(1)} ms · ` +
      `describe ${(tDescribe / timed).toFixed(1)} ms · ` +
      `search ${(tSearch / timed).toFixed(1)} ms`,
    );
  }
  return out;
}
