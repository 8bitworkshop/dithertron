import { RGBDistanceFunction } from "./types.js";
import { range, sqr } from "./util.js";

export interface ColorChoice {
    ind: number;
    count: number;
}

export class Centroid {
    r: number = 0;
    g: number = 0;
    b: number = 0;
    n: number = 0;
    add(rgb: number) {
        this.r += (rgb >> 0) & 0xff;
        this.g += (rgb >> 8) & 0xff;
        this.b += (rgb >> 16) & 0xff;
        this.n++;
    }
    getAvgRGB(k: number) {
        var r = Math.max(0, Math.min(255, this.r * k / this.n));
        var g = Math.max(0, Math.min(255, this.g * k / this.n));
        var b = Math.max(0, Math.min(255, this.b * k / this.n));
        return (r << 0) | (g << 8) | (b << 16);
    }
}

// Larger palettes than this are too slow to search in full for every centroid.
const MAX_EXHAUSTIVE_COLORS = 4096;

// Evenly spaced indices of an RGB palette are nearly all the same red. When
// picking this many colors, or from a palette this large, many of them would
// never be used, so start from the image's own colors instead.
const MIN_IMAGE_SEED_COUNT = 256;
const MIN_IMAGE_SEED_PALETTE = 65536;

// The palette colors not chosen yet. Large palettes are split into an 8x8x8
// grid of RGB cells, so that a search only has to look at the colors near the
// target. This works best if a large palette covers the RGB cube evenly.
class ColorPool {
    private cells: number[][] = [];
    private grid: boolean;
    constructor(private colors: Uint32Array, private distfn: RGBDistanceFunction) {
        this.grid = colors.length > MAX_EXHAUSTIVE_COLORS;
        if (this.grid) {
            for (let i=0; i<512; i++) this.cells.push([]);
            colors.forEach((rgb, i) => this.cells[this.cellOf(rgb)].push(i));
        } else {
            this.cells.push(range(0, colors.length));
        }
    }
    private cellOf(rgb: number) {
        return this.grid ? ((rgb >> 5) & 7) | ((rgb >> 10) & 0x38) | ((rgb >> 15) & 0x1c0) : 0;
    }
    // palette indices in the target's cell and those touching it
    private near(rgb: number): number[] {
        if (!this.grid) return this.cells[0];
        const cell = this.cellOf(rgb);
        const r = cell & 7, g = (cell >> 3) & 7, b = cell >> 6;
        const lists: number[][] = [];
        for (let bb=Math.max(0, b-1); bb<=Math.min(7, b+1); bb++)
            for (let gg=Math.max(0, g-1); gg<=Math.min(7, g+1); gg++)
                for (let rr=Math.max(0, r-1); rr<=Math.min(7, r+1); rr++)
                    lists.push(this.cells[rr | (gg << 3) | (bb << 6)]);
        return lists.flat();
    }
    closest(rgb: number): number {
        let ind = getClosestRGB(rgb, this.near(rgb), this.colors, this.distfn);
        // nothing left nearby? look everywhere
        if (ind < 0 && this.grid) ind = getClosestRGB(rgb, this.cells.flat(), this.colors, this.distfn);
        return ind;
    }
    // leave a color out of later searches
    remove(rgb: number) {
        const cell = this.cellOf(rgb);
        this.cells[cell] = this.cells[cell].filter((i) => this.colors[i] != rgb);
    }
}

export function reducePaletteChoices(
    imageData: Uint32Array, 
    colors: Uint32Array, 
    count: number, 
    diversity: number,
    distfn: RGBDistanceFunction) : ColorChoice[] 
{
    var histo = new Int32Array(colors.length);
    var err = new Int32Array(4);
    var tmp = new Uint8ClampedArray(4);
    var tmp2 = new Uint32Array(tmp.buffer);
    var bias = diversity*0.5 + 0.5;
    let decay = diversity*0.25 + 0.65;
    // choose initial centroids from palette
    var centroids : Centroid[] = [];
    var inds : number[] = [];
    const seedFromImage = count < colors.length
        && (count >= MIN_IMAGE_SEED_COUNT || colors.length >= MIN_IMAGE_SEED_PALETTE);
    const seeds = seedFromImage ? new ColorPool(colors, distfn) : null;
    for (let i=0; i<count; i++) {
        if (seeds) {
            // use pixels spread over the image
            let rgb = imageData[Math.floor((i + 0.5) * imageData.length / count)];
            let ind = seeds.closest(rgb);
            inds.push(ind);
            seeds.remove(colors[ind]);
        } else {
            inds.push(Math.floor(i * (colors.length-1) / count));
        }
        centroids.push(new Centroid());
    }
    // iterate over the frame a max. number of items
    for (let iter=0; iter<10; iter++) {
        // iterate over pixels, skipping some for performance
        for (let i=iter; i<imageData.length; i+=(i&15)+1) {
            let rgbref = imageData[i];
            err[0] += rgbref & 0xff;
            err[1] += (rgbref >> 8) & 0xff;
            err[2] += (rgbref >> 16) & 0xff;
            tmp[0] = err[0];
            tmp[1] = err[1];
            tmp[2] = err[2];
            let ind1 = getClosestRGB(tmp2[0], inds, colors, distfn);
            let alt = colors[ind1];
            centroids[inds.indexOf(ind1)].add(tmp2[0]);
            let score = distfn(tmp2[0], alt);
            histo[ind1] += Math.max(0, 256 - score);
            err[0] -= (alt & 0xff);
            err[1] -= ((alt >> 8) & 0xff);
            err[2] -= ((alt >> 16) & 0xff);
            err[0] *= decay;
            err[1] *= decay;
            err[2] *= decay;
        }
        // move colors if the new one is better
        var pool = new ColorPool(colors, distfn);
        var nchanged = 0;
        for (let i=0; i<count; i++) {
            // find closest palette color to centroid mean
            let cent = centroids[i];
            let current = colors[inds[i]];
            let ind2 = pool.closest(cent.getAvgRGB(bias));
            let better = colors[ind2];
            // if it's different, update the color
            if (better != current) {
                inds[i] = ind2;
                nchanged++;
                //console.log(iter, i, inds[i], ind2, score);
            }
            // don't use this color again
            pool.remove(better);
        }
        if (nchanged == 0) break;
    }
    // sort resulting colors by intensity
    var result = inds.map((ind) => { return {ind, count:histo[ind]} });
    result.sort((a,b) => intensity(colors[a.ind]) - intensity(colors[b.ind]));
    return result;
}

export function reducePalette(
    imageData: Uint32Array,
    colors: Uint32Array,
    count: number,
    diversity: number,
    distfn : RGBDistanceFunction) : Uint32Array 
{
    if (colors.length == count) return new Uint32Array(colors);
    var choices = reducePaletteChoices(imageData, colors, count, diversity, distfn);
    return new Uint32Array(choices.map((x) => colors[x.ind]));
}

//

// Per-pixel error diffusion runs in the hot loop; reuse a buffer instead of
// allocating a new array for every pixel. Callers must consume the result
// before the next call.
const _rgbaDiff = [0, 0, 0];

export function getRGBADiff(rgbref: number, rgbimg: number) {
    _rgbaDiff[0] = (rgbref & 0xff) - (rgbimg & 0xff);
    _rgbaDiff[1] = ((rgbref >> 8) & 0xff) - ((rgbimg >> 8) & 0xff);
    _rgbaDiff[2] = ((rgbref >> 16) & 0xff) - ((rgbimg >> 16) & 0xff);
    return _rgbaDiff;
}

export function getRGBAErrorAbsolute(rgbref: number, rgbimg: number) {
    var mag = 0;
    for (var i=0; i<3; i++) {
        var d = (rgbref & 0xff) - (rgbimg & 0xff);
        mag += sqr(d);
        rgbref >>= 8;
        rgbimg >>= 8;
    }
    return Math.sqrt(mag);
}

// TODO???
export function getRGBAErrorHue(rgbref: number, rgbimg: number) {
    var r1 = ((rgbref>>0) & 0xff);
    var g1 = ((rgbref>>8) & 0xff);
    var b1 = ((rgbref>>16) & 0xff);
    var r2 = ((rgbimg>>0) & 0xff);
    var g2 = ((rgbimg>>8) & 0xff);
    var b2 = ((rgbimg>>16) & 0xff);
    var b = 256;
    var avg1 = (r1+g1+b1)/3 + b;
    var avg2 = (r2+g2+b2)/3 + b;
    r1 /= avg1;
    g1 /= avg1;
    b1 /= avg1;
    r2 /= avg2;
    g2 /= avg2;
    b2 /= avg2;
    //var mag2 = Math.sqrt(sqr(r1-r2)*9 + sqr(g1-g2)*25 + sqr(b1-b2)*4);
    //var mag2 = Math.sqrt(sqr(r1-r2)*3 + sqr(g1-g2)*5 + sqr(b1-b2)*3);
    var mag2 = Math.sqrt(sqr(r1-r2) + sqr(g1-g2) + sqr(b1-b2))*256;
    return mag2;
}

export function getRGBAErrorPerceptual(rgbref: number, rgbimg: number) {
    var r1 = ((rgbref>>0) & 0xff);
    var g1 = ((rgbref>>8) & 0xff);
    var b1 = ((rgbref>>16) & 0xff);
    var r2 = ((rgbimg>>0) & 0xff);
    var g2 = ((rgbimg>>8) & 0xff);
    var b2 = ((rgbimg>>16) & 0xff);
    var rmean = (r1 + r2) / 2;
    var r = r1 - r2;
    var g = g1 - g2;
    var b = b1 - b2;
    return Math.sqrt((((512+rmean)*r*r)/256) + 4*g*g + (((767-rmean)*b*b)/256));
}

export function getRGBAErrorMax(rgbref: number, rgbimg: number) {
    var r1 = ((rgbref>>0) & 0xff);
    var g1 = ((rgbref>>8) & 0xff);
    var b1 = ((rgbref>>16) & 0xff);
    var r2 = ((rgbimg>>0) & 0xff);
    var g2 = ((rgbimg>>8) & 0xff);
    var b2 = ((rgbimg>>16) & 0xff);
    return Math.max(Math.abs(r1-r2), Math.abs(g1-g2), Math.abs(b1-b2));
}

export function intensity(rgb: number) {
    return getRGBAErrorPerceptual(0, rgb);
}

export const ERROR_FUNCTIONS = {
    'perceptual': getRGBAErrorPerceptual,
    'hue': getRGBAErrorHue,
    'dist': getRGBAErrorAbsolute,
    'max': getRGBAErrorMax,
}

// Chroma (colorfulness) of a packed RGB value: 0 for a gray, 255 for the most
// saturated color possible.
export function getRGBChroma(rgb: number) {
    const r = rgb & 0xff;
    const g = (rgb >> 8) & 0xff;
    const b = (rgb >> 16) & 0xff;
    return Math.max(r, g, b) - Math.min(r, g, b);
}

// Source colors with less chroma than this are considered grayscale. Tinting
// from JPEG compression and resizing stays below it.
const GRAY_CHROMA_THRESHOLD = 48;

// Palette entries with less chroma than this count as gray when deciding
// whether a palette can represent grays at all.
const PALETTE_GRAY_CHROMA = 24;

// Wraps an error function so that when the source pixel is (nearly) gray, a
// colorful palette entry is penalized relative to a gray one. Without this a
// palette with few grays (e.g. the TMS9918A) may pick midtone colors for a
// black-and-white image because they are, by raw perceptual distance, slightly
// closer than the available light gray. `grayBias` scales the penalty; colored
// source pixels are unaffected, so photos keep their colors.
//
// The bias only makes sense when the palette actually has gray shades to pick.
// If it has fewer than two (the Game Boy's green screen has none, the 4-color
// CGA sets only have black), penalizing colorfulness would just push every
// gray toward the darkest, dullest entry: white turns into mid green on the
// Game Boy and a mid gray turns into black on CGA. In that case return the
// plain error function, so the `grayBias` setting has no effect.
export function makeGrayBiasErrorFunction(errfn: RGBDistanceFunction, grayBias: number, pal?: ArrayLike<number>): RGBDistanceFunction {
    if (!(grayBias > 0)) return errfn;
    if (pal != null) {
        let grayEntries = 0;
        for (let i = 0; i < pal.length; i++) {
            if (getRGBChroma(pal[i]) < PALETTE_GRAY_CHROMA) grayEntries++;
        }
        if (grayEntries < 2) return errfn;
    }
    return (a: number, b: number) => {
        const base = errfn(a, b);
        const sourceChroma = getRGBChroma(a);
        if (sourceChroma >= GRAY_CHROMA_THRESHOLD) return base;
        const grayness = 1 - sourceChroma / GRAY_CHROMA_THRESHOLD;
        const paletteColorfulness = getRGBChroma(b) / 255;
        return base * (1 + grayBias * grayness * paletteColorfulness);
    };
}

export function getRGBAErrorArr(a: number, b: number) {
    var err = [0,0,0];
    for (var i=0; i<3; i++) {
        err[i] = ((a & 0xff) - (b & 0xff));
        a >>= 8;
        b >>= 8;
    }
    return err;
}

export function getClosestRGB(rgb:number, inds:number[], pal:Uint32Array, distfn:RGBDistanceFunction) {
    var best = 9999999;
    var bestidx = -1;
    for (var i=0; i<inds.length; i++) {
        let ind = inds[i];
        if (ind >= 0) {
            var col = pal[inds[i]];
            var score = distfn(rgb, col);
            if (score < best) {
                best = score;
                bestidx = inds[i];
            }
        }
    }
    return bestidx;
}

export function scoreRGBDistances(rgb:number, inds:number[], pal:Uint32Array, distfn:RGBDistanceFunction) {
    let scores: {i:number, ind:number, rgb:number, col:number, score:number}[] = [];
    for (let i=0; i<inds.length; i++) {
        var col = pal[inds[i]];
        var score = distfn(rgb, col);
        scores[i] = {i, ind:inds[i], rgb, col, score};
    }
    return scores;
}

//

export function getHistogram(inds: number[]) {
    var histo = new Uint32Array(256);
    inds.forEach((x) => histo[x]++);
    return getChoices(histo);
}

export function getChoices(histo: Uint32Array) {
    var choices : {count:number,ind:number}[] = [];
    for (var i=0; i<histo.length; i++) {
        if (histo[i] > 0) {
            choices.push({count:histo[i], ind:i});
        }
    }
    choices.sort((a,b) => b.count - a.count);
    return choices;
}

export function rgb2tuple(arr: number[]) {
    return arr.map((x) => [(x>>0) & 0xff, (x>>8) & 0xff, (x>>16) & 0xff]);
}

export function convertToSystemPalette(pal: Uint32Array, syspal: Uint32Array | number[]) {
    return pal.map((rgba) => syspal.indexOf(rgba & 0xffffff));
}

