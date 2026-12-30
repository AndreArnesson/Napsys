import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Holding } from '../../supabase/functions/montrose-sync/holdings';

export function summarize(positions: Holding[], links: Map<number, string | null>) {
  const total = positions.reduce((sum, p) => sum + p.value, 0);
  const weights = new Map<string, number>();
  for (const p of positions) {
    const company = links.get(p.id);
    if (company) weights.set(company, (weights.get(company) ?? 0) + (total ? p.value / total : 0));
  }
  return { total, weights, unmatched: positions.filter(p => !links.get(p.id)).length };
}

export function useMontrose(userId?: string, date = '') {
  return useQuery({
    queryKey: ['montrose', userId, 'holdings', date],
    enabled: !!userId,
    retry: 1,
    queryFn: async () => {
      let snapshots = supabase.from('montrose_snapshots').select('snapshot_date, synced_at, positions').eq('user_id', userId!);
      if (date) snapshots = snapshots.eq('snapshot_date', date);
      const [history, mapping] = await Promise.all([
        snapshots.order('snapshot_date', { ascending: false }).limit(1),
        supabase.from('montrose_links').select('orderbook_id, company_id').eq('user_id', userId!),
      ]);
      if (history.error || mapping.error) throw history.error || mapping.error;
      const snapshot = history.data?.[0];
      const positions = snapshot?.positions ?? [];
      const links = new Map<number, string | null>(mapping.data?.map(item => [item.orderbook_id, item.company_id]));
      return { snapshot, links, positions, ...summarize(positions, links) };
    },
  });
}
