import { LevelMap } from '@/components/LevelMap';
import { getPack } from '@/packs/registry';
import { useSettings } from '@/store/settings';

/** Openings: the active opening block as a game level map. */
export default function OpeningsScreen() {
  const active = useSettings((s) => s.activePack);
  return <LevelMap packId={getPack(active) ? active : 'london'} />;
}
