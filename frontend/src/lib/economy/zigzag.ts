/**
 * Whether a path swings back and forth from one period to the next: it turns round in at least
 * four periods in a row, and each of those swings is over 3% of the path's largest distance from 0.
 */
export function zigzags(y: readonly number[]): boolean {
  const limit = 0.03 * Math.max(0, ...y.map(Math.abs));
  let turns = 0;
  for (let i = 2; i < y.length; i++) {
    const [before, after] = [y[i - 1]! - y[i - 2]!, y[i]! - y[i - 1]!];
    const turned = before * after < 0 && Math.min(Math.abs(before), Math.abs(after)) > limit;
    turns = turned ? turns + 1 : 0;
    if (turns === 4) return true;
  }
  return false;
}
