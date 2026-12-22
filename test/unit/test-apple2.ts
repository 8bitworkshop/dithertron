import { t } from "tap";
import { doTest } from "../test-utils.js";
import { exportNative, getSystem } from "../../src/api.js";

doTest('apple2.hires', 'myersflat.jpg', { maxiters: 10, quality: 100, diffuse: 0.5 });
doTest('apple2.lores', 'myersflat.jpg', { maxiters: 5, quality: 100, diffuse: 0.5 });
doTest('apple2.dblhires', 'myersflat.jpg', { maxiters: 5, quality: 60, diffuse: 0.5 });

t.test('apple2.lores export', async t => {
    const width = 40, height = 48;
    const indexed = new Uint32Array(width * height);
    for (let i = 0; i < indexed.length; i++) indexed[i] = ((i * 7919) >> 3) % 16;
    const sys = getSystem('apple2.lores');
    const out = exportNative({ img: indexed, width, height, pal: new Uint32Array(sys.pal), indexed, content: null, final: true }, sys)!;
    t.equal(out.length, 0x400, 'one text page');
    // base addresses of the 24 text rows, from the Apple II reference manual
    const rows = [0x400, 0x480, 0x500, 0x580, 0x600, 0x680, 0x700, 0x780,
        0x428, 0x4a8, 0x528, 0x5a8, 0x628, 0x6a8, 0x728, 0x7a8,
        0x450, 0x4d0, 0x550, 0x5d0, 0x650, 0x6d0, 0x750, 0x7d0];
    let bad = 0;
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
            const byte = out[rows[y >> 1] - 0x400 + x];
            if (((y & 1) ? byte >> 4 : byte & 15) !== indexed[y * width + x]) bad++;
        }
    t.equal(bad, 0, 'upper pixel in the low nibble of each byte');
});
