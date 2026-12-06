export const C = {
  ink: "#16131d",
  night: "#2a2333",
  dusk: "#4b3d52",
  pine: "#1e4b45",
  felt: "#2d6e5a",
  moss: "#4c9a6f",
  paper: "#f5ead0",
  tan: "#d2bd96",
  sand: "#9a8a70",
  red: "#de4f3b",
  wine: "#96303f",
  gold: "#f3c244",
  amber: "#b97f2a",
  sky: "#5b9bd0",
  navy: "#2f4a85",
};

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const SPREAD = 20;

const RGB = Object.values(C).map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));

function nearest(r, g, b) {
  let best = RGB[0];
  let least = Infinity;
  for (const c of RGB) {
    const dr = r - c[0];
    const dg = g - c[1];
    const db = b - c[2];
    const d = dr * dr * 3 + dg * dg * 6 + db * db * 2;
    if (d < least) [best, least] = [c, d];
  }
  return best;
}

export function posterize(pixels, size) {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nudge = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47) * SPREAD;
      const [r, g, b] = nearest(pixels[i] + nudge, pixels[i + 1] + nudge, pixels[i + 2] + nudge);
      pixels[i] = r;
      pixels[i + 1] = g;
      pixels[i + 2] = b;
      pixels[i + 3] = 255;
    }
  }
}
