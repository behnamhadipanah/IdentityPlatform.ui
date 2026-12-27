import { rosetteLine } from './engraving';

describe('rosetteLine', () => {
  it('draws a closed line that stays inside its ring', () => {
    const path = rosetteLine(300, 50, 6, 0);
    expect(path.startsWith('M')).toBe(true);
    expect(path.endsWith('Z')).toBe(true);
    const radii = [...path.matchAll(/([\d.]+) ([\d.]+)/g)].map(([, x, y]) => Math.hypot(Number(x) - 500, Number(y) - 500));
    expect(Math.min(...radii)).toBeGreaterThanOrEqual(249.9);
    expect(Math.max(...radii)).toBeLessThanOrEqual(350.1);
  });
});
