import { samplePack } from '../pack/fixtures';
import { indexPack } from '../pack/indexer';
import { validatePack } from '../pack/validate';
import { pickDrill } from './drill';
import { seededRandom } from './exam';

function index() {
  const v = validatePack(samplePack());
  if (!v.ok) throw new Error(v.errors.join('\n'));
  return indexPack(v.pack);
}

describe('pickDrill', () => {
  it('picks a position where it is our move, not at the very start', () => {
    const idx = index();
    const rand = seededRandom(7);
    for (let i = 0; i < 20; i++) {
      const task = pickDrill(idx, rand)!;
      const steps = idx.lines.get(task.lineId)!.steps;
      expect(task.startPly).toBeGreaterThanOrEqual(2);
      expect(steps[task.startPly]!.ours).toBe(true);
      expect(task.ourMoves).toBeGreaterThanOrEqual(1);
      expect(task.ourMoves).toBeLessThanOrEqual(3);
    }
  });

  it('can avoid repeating the previous task', () => {
    const idx = index();
    const first = pickDrill(idx, () => 0)!;
    const second = pickDrill(idx, () => 0, 3, first)!;
    expect(`${second.lineId}${second.startPly}`).not.toBe(`${first.lineId}${first.startPly}`);
  });
});
