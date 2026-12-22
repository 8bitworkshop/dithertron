import t from 'tap';
import { loadDither } from '../test-utils.js';
import * as exportfuncs from '../../src/export/exportfuncs.js';
import { exportNative, getSystem } from '../../src/api.js';
import { PixelsAvailableMessage } from '../../src/common/types.js';

async function dither(sysid: string): Promise<PixelsAvailableMessage> {
    const dt = await loadDither(sysid, 'parrot.jpg');
    dt.clear();
    let last: PixelsAvailableMessage | undefined;
    dt.pixelsAvailable = (msg) => { last = msg; };
    for (let i = 0; i < 5 && dt.iterate(); i++);
    return last!;
}

// color number at x, y: one bit from each plane, leftmost pixel in the high bit
function planeBits(planes: Uint8Array, count: number, width: number, height: number, x: number, y: number): number {
    const planeSize = width / 8 * height;
    let v = 0;
    for (let p = 0; p < count; p++)
        v |= ((planes[p * planeSize + y * width / 8 + (x >> 3)] >> (7 - (x & 7))) & 1) << p;
    return v;
}

// decode every pixel and count those that differ from the dithered image
function countBad(img: PixelsAvailableMessage, planes: Uint8Array, count: number, color: (v: number) => number): number {
    let bad = 0;
    for (let y = 0; y < img.height; y++)
        for (let x = 0; x < img.width; x++) {
            const v = planeBits(planes, count, img.width, img.height, x, y);
            if (color(v) !== (img.img[y * img.width + x] & 0xffffff)) bad++;
        }
    return bad;
}

t.test('pc98 export', async t => {
    const img = await dither('pc98');
    const out = exportNative(img, getSystem('pc98'))!;
    t.equal(out.length, 48 + 4 * 32000, '16 GRB palette entries and four 640x400 planes');
    t.ok(out.subarray(0, 48).every((v) => v < 16), 'palette values are 4 bits');
    // palette bytes are green, red, blue
    const color = (v: number) => (out[v * 3 + 1] * 17) | (out[v * 3] * 17 << 8) | (out[v * 3 + 2] * 17 << 16);
    t.equal(countBad(img, out.subarray(48), 4, color), 0, 'planes and palette reproduce the image');
});

t.test('pc98 palette and plane order', async t => {
    const indexed = new Uint32Array(640 * 400);
    indexed[0] = 1;
    indexed[7] = 8;
    const pal = new Uint32Array(16);
    pal[1] = 0x3322ff; // red ff, green 22, blue 33
    const out = exportfuncs.exportPC98({ img: indexed, width: 640, height: 400, pal, indexed, content: null, final: true }, getSystem('pc98'));
    t.same([...out.subarray(3, 6)], [2, 15, 3], 'green, red, blue');
    t.equal(out[48], 0x80, 'color bit 0 is the first plane, leftmost pixel is the high bit');
    t.equal(out[48 + 3 * 32000], 0x01, 'color bit 3 is the last plane');
});

t.test('pc88 export', async t => {
    const img = await dither('pc88');
    const out = exportNative(img, getSystem('pc88'))!;
    t.equal(out.length, 3 * 16000, 'three 640x200 planes');
    // planes are blue, red, green
    const color = (v: number) => ((v & 2) ? 0xff : 0) | ((v & 4) ? 0xff00 : 0) | ((v & 1) ? 0xff0000 : 0);
    t.equal(countBad(img, out, 3, color), 0, 'planes reproduce the image');
});
