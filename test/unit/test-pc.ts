import t from 'tap';
import { exportNative } from '../../src/api.js';
import { SYSTEMS } from '../../src/settings/systems.js';
import { CGA_RGB } from '../../src/settings/palettes.js';
import { DithertronSettings, PixelsAvailableMessage } from '../../src/common/types.js';

const systems = (prefix: string) => SYSTEMS.filter((s): s is DithertronSettings => !!s?.id.startsWith(prefix));

// an image using every color, with no symmetry that could hide a reversed byte
function testImage(sys: DithertronSettings, colors: number): PixelsAvailableMessage {
    const { width, height } = sys;
    const indexed = new Uint32Array(width * height);
    for (let i = 0; i < indexed.length; i++) indexed[i] = ((i * 7919) >> 3) % colors;
    return { img: indexed, width, height, pal: new Uint32Array(sys.pal), indexed, content: null, final: true };
}

function countBad(img: PixelsAvailableMessage, read: (x: number, y: number) => number): number {
    let bad = 0;
    for (let y = 0; y < img.height; y++)
        for (let x = 0; x < img.width; x++)
            if (read(x, y) !== img.indexed[y * img.width + x]) bad++;
    return bad;
}

t.test('cga exports match video memory', async t => {
    const cga = systems('x86.cga.');
    t.equal(cga.length, 6);
    for (const sys of cga) {
        const img = testImage(sys, 4);
        const out = exportNative(img, sys)!;
        t.equal(out.length, 0x2000 + 8000, `${sys.id}: two interleaved banks`);
        const read = (x: number, y: number) =>
            (out[(y & 1) * 0x2000 + (y >> 1) * 80 + (x >> 2)] >> (6 - (x & 3) * 2)) & 3;
        t.equal(countBad(img, read), 0, `${sys.id}: packed pixels, leftmost in the high bits`);
    }
});

t.test('ega exports hold four planes', async t => {
    const ega = systems('x86.ega.');
    t.equal(ega.length, 2);
    for (const sys of ega) {
        const img = testImage(sys, 16);
        const file = exportNative(img, sys)!;
        // mode 10h starts with its 16 palette registers
        const palSize = sys.reduce ? 16 : 0;
        const out = file.subarray(palSize);
        const rowBytes = sys.width / 8, planeSize = rowBytes * sys.height;
        t.equal(out.length, 4 * planeSize, `${sys.id}: four planes`);
        const read = (x: number, y: number) => {
            let v = 0;
            for (let p = 0; p < 4; p++)
                v |= ((out[p * planeSize + y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1) << p;
            return v;
        };
        t.equal(countBad(img, read), 0, `${sys.id}: leftmost pixel is the high bit`);
    }
});

t.test('ega mode 10h palette registers', async t => {
    const sys = systems('x86.ega.10h')[0];
    // the standard 16 colors have well-known register values
    const img = testImage(sys, 16);
    img.pal = new Uint32Array(CGA_RGB);
    t.same([...exportNative(img, sys)!.subarray(0, 16)],
        [0, 1, 2, 3, 4, 5, 0x14, 7, 0x38, 0x39, 0x3a, 0x3b, 0x3c, 0x3d, 0x3e, 0x3f]);
});
