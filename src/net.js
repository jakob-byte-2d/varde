// Online spill. Databasen tar bare imot kall til varde_-funksjonene, og nøkkelen under er laget for å være offentlig.
import { createClient } from '@supabase/supabase-js';
const db = createClient('https://xgijzzboplladoshjhek.supabase.co', 'sb_publishable_TvE7O0HgW3QM8hYG3nR9oA_ivxRow0E', { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'varde-auth' } });

export const call = async (name, args) => {
  const { data, error } = await db.rpc('varde_' + name, args).abortSignal(AbortSignal.timeout(12000));
  if (error) throw new Error(error.message || 'network');
  return data;
};
// Sier fra når den andre har gjort noe, og hvem som er til stede. Selve trekket hentes alltid fra databasen.
export const listen = (id, who, { changed, present }) => {
  const ch = db.channel('varde:' + id, { config: { presence: { key: who ?? 'x' }, broadcast: { self: false } } });
  ch.on('broadcast', { event: 'changed' }, changed)
    .on('presence', { event: 'sync' }, () => present(Object.keys(ch.presenceState())))
    .subscribe(s => { if (s === 'SUBSCRIBED') { if (who) ch.track({}); changed(); } });
  return { tell: () => ch.send({ type: 'broadcast', event: 'changed', payload: {} }), stop: () => db.removeChannel(ch) };
};
