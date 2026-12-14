import { useEffect, useState, type FormEvent } from 'react';
import { supabase, errMsg } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header } from '../../ui';

interface Req { id: string; name: string; area: string }

// Creators name the restaurants they want on On the House. On the House uses the list to decide who to invite.
export default function RequestRestaurant() {
  const { profile } = useAuth();
  const [name, setName] = useState('');
  const [area, setArea] = useState('');
  const [mine, setMine] = useState<Req[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    if (!profile) return;
    supabase.from('restaurant_requests').select('id, name, area').eq('requested_by', profile.id).order('created_at', { ascending: false })
      .then(({ data }) => setMine((data as Req[]) ?? []));
  };
  useEffect(load, [profile]);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!profile || name.trim().length < 2) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('restaurant_requests').insert({ name: name.trim(), area: area.trim(), requested_by: profile.id });
    setBusy(false);
    if (error) return setError(error.code === '23505' ? 'You already requested that one.' : errMsg(error));
    setName('');
    setArea('');
    load();
  }

  return (
    <div className="page">
      <Header title="Request a restaurant" back />
      <p className="muted">Tell us where you want to eat. We invite the most-requested spots first. A restaurant only appears on On the House once its owner signs up.</p>
      <form className="form" onSubmit={add}>
        <label className="field"><span>Restaurant name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required /></label>
        <label className="field"><span>Area (optional)</span><input value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. Mill Ave" maxLength={60} /></label>
        <ErrorNote msg={error} />
        <button className="btn dark" disabled={busy}>{busy ? 'Sending…' : 'Send request'}</button>
      </form>
      {mine.length > 0 && (
        <>
          <h2 className="section-title">Your requests</h2>
          <div className="list">
            {mine.map((r) => (
              <div className="row" key={r.id}><div className="row-main"><div className="row-title">{r.name}</div>{r.area && <div className="row-meta">{r.area}</div>}</div></div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
