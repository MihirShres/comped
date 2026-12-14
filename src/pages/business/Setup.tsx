import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase, errMsg, money, safePhoto } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header } from '../../ui';
import { startTour } from '../../tour';
import { CreatorsEyeCard } from '../../components/business/shared';

const COLORS = ['#B4532A', '#1E4D3B', '#3F4A32', '#1C1A17', '#1F3A5F', '#8A2846', '#5B3A21', '#C2410C'];
const CATEGORIES = ['Restaurant', 'Café', 'Bar', 'Bakery', 'Dessert', 'Food truck', 'Salon', 'Gym', 'Boutique', 'Other'];

const Count = ({ n, max }: { n: number; max: number }) => <span className="biz-counter">{n}/{max}</span>;

export default function BusinessSetup({ editing = false }: { editing?: boolean }) {
  const { profile, business, refresh } = useAuth();
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Restaurant');
  const [neighborhood, setNeighborhood] = useState('');
  const [address, setAddress] = useState('');
  const [ig, setIg] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [budget, setBudget] = useState('500');
  const [description, setDescription] = useState('');
  const [perk, setPerk] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [hours, setHours] = useState('');
  const [website, setWebsite] = useState('');
  const [menu, setMenu] = useState('');
  const [gallery, setGallery] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!business) return;
    setName(business.name);
    setCategory(business.category);
    setNeighborhood(business.neighborhood);
    setAddress(business.address);
    setIg(business.instagram_handle);
    setColor(business.brand_color);
    setBudget(String(Math.round(business.monthly_budget_cents / 100)));
    setDescription(business.description ?? '');
    setPerk(business.follower_perk ?? '');
    setPhoto(business.photo_url);
    setHours(business.hours ?? '');
    setWebsite(business.website ?? '');
    setMenu(business.menu_highlights ?? '');
    setGallery(business.gallery ?? []);
  }, [business]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    const site = website.trim() ? (/^https:\/\//i.test(website.trim()) ? website.trim() : 'https://' + website.trim().replace(/^http:\/\//i, '')) : '';
    setBusy(true);
    setError(null);
    const row = {
      name: name.trim(),
      category,
      neighborhood: neighborhood.trim(),
      address: address.trim(),
      instagram_handle: ig.trim().replace(/^@/, ''),
      brand_color: color,
      monthly_budget_cents: Math.max(0, Math.round(parseFloat(budget || '0') * 100)),
      description: description.trim(),
      follower_perk: perk.trim(),
      photo_url: photo,
      hours: hours.trim(),
      website: site,
      menu_highlights: menu.trim(),
      gallery,
    };
    const { error } = business
      ? await supabase.from('businesses').update(row).eq('id', business.id)
      : await supabase.from('businesses').insert({ ...row, owner_id: profile.id });
    setBusy(false);
    if (error) return setError(errMsg(error));
    await refresh();
    if (editing) nav('/');
  }

  async function upload(file: File | undefined, kind: 'cover' | 'gallery' = 'cover') {
    if (!file || !profile) return;
    if (kind === 'gallery' && gallery.length >= 6) return setError('Up to 6 gallery photos.');
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return setError('Use a JPG, PNG or WebP photo.');
    if (file.size > 5 * 1024 * 1024) return setError('Photo must be under 5 MB.');
    setUploading(true);
    setError(null);
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${profile.id}/${kind}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from('business-photos').upload(path, file, { contentType: file.type, upsert: false });
    setUploading(false);
    if (error) return setError(errMsg(error));
    const publicUrl = supabase.storage.from('business-photos').getPublicUrl(path).data.publicUrl;
    if (kind === 'gallery') setGallery((g) => [...g, publicUrl].slice(0, 6));
    else setPhoto(publicUrl);
  }

  const budgetCents = Math.max(0, Math.round(parseFloat(budget || '0') * 100)) || 0;
  const dishes = menu.split('\n').map((d) => d.trim()).filter(Boolean);

  return (
    <div className="page">
      <Header title={editing ? 'Business settings' : 'Set up your business'} back={editing ? '/' : undefined} kicker={editing ? undefined : 'On the House for business'} />
      {!editing && <p className="muted">This is what creators see when they browse your offers. You can change any of it later.</p>}
      <form className="form" onSubmit={save}>
        <section className="biz-section" aria-labelledby="set-preview">
          <h2 id="set-preview" className="biz-section-title">How creators see you</h2>
          <div className="card pad biz-preview-card">
            <CreatorsEyeCard business={{ name, brand_color: color, photo_url: photo, category, neighborhood, verified: business?.verified, rating_avg: business?.rating_avg ?? null, rating_count: business?.rating_count ?? 0 }}>
              {description.trim() && <div className="small biz-quote">{description.trim()}</div>}
              {hours.trim() && <div className="card-meta">{hours.trim()}</div>}
              {dishes.length > 0 && <div className="tags biz-tags">{dishes.slice(0, 4).map((d) => <span key={d}>{d}</span>)}</div>}
              {perk.trim() && <div className="small"><strong>Follower perk:</strong> {perk.trim()}</div>}
            </CreatorsEyeCard>
            <p className="small muted">Live preview. It updates as you type and nothing is saved until you tap {editing ? 'Save changes' : 'Create business'}.{!safePhoto(photo) && ' Without your own cover photo, creators see a stock photo for your category, if there is one.'}</p>
          </div>
        </section>

        <section className="biz-section" aria-labelledby="set-basics">
          <h2 id="set-basics" className="biz-section-title">Basics</h2>
          <label className="field"><span>Business name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required /></label>
          <label className="field"><span>Category</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          </label>
          <label className="field"><span>Neighborhood</span><input value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} placeholder="e.g. Mill Ave, Tempe" maxLength={60} /></label>
          <label className="field"><span>Address</span><input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={120} autoComplete="street-address" /></label>
          <label className="field"><span>Instagram handle creators must tag (required)</span><input value={ig} onChange={(e) => setIg(e.target.value)} placeholder="@yourspot" maxLength={40} autoCapitalize="none" autoCorrect="off" required pattern="@?[A-Za-z0-9._]{1,30}" title="Your Instagram handle, letters, numbers, dots and underscores" /></label>
          <p className="small muted biz-help">Every post has to start with “Free meal from {ig.trim() ? '@' + ig.trim().replace(/^@/, '') : name.trim() || 'your business'} #ad #onthehouse”, so check the handle is exact.</p>
          <div className="field">
            <span>Logo color</span>
            <div className="swatches">
              {COLORS.map((c) => (
                <button type="button" key={c} aria-label={'Color ' + c} aria-pressed={color === c} className={'swatch' + (color === c ? ' on' : '')} style={{ background: c }} onClick={() => setColor(c)} />
              ))}
            </div>
          </div>
        </section>

        <section className="biz-section" aria-labelledby="set-photos">
          <h2 id="set-photos" className="biz-section-title">Photos</h2>
          <div className="field">
            <span>Cover photo</span>
            <label className="photo-picker" style={safePhoto(photo) ? { backgroundImage: `url("${safePhoto(photo)}")` } : undefined}>
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
              <span>{uploading ? 'Uploading…' : photo ? 'Change photo' : 'Add a photo of your food or space'}</span>
            </label>
          </div>
          <div className="field">
            <span>More photos ({gallery.length} of 6)</span>
            <div className="gallery-edit">
              {gallery.map((src) => (
                <div key={src} className="gallery-item" style={{ backgroundImage: `url("${src}")` }}>
                  <button type="button" aria-label="Remove photo" onClick={() => setGallery((g) => g.filter((u) => u !== src))}>×</button>
                </div>
              ))}
              {gallery.length < 6 && (
                <label className="gallery-add">
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { upload(e.target.files?.[0], 'gallery'); e.target.value = ''; }} />
                  <span aria-hidden="true">+</span><span className="sr-only">Add a gallery photo</span>
                </label>
              )}
            </div>
          </div>
          <p className="small muted biz-help">JPG, PNG or WebP, under 5 MB each. Photos of the food creators will order work best.</p>
        </section>

        <section className="biz-section" aria-labelledby="set-details">
          <h2 id="set-details" className="biz-section-title">Details creators see</h2>
          <label className="field"><span>Short description</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} rows={2} placeholder="What you're known for, in a sentence." />
            <Count n={description.length} max={300} />
          </label>
          <label className="field"><span>Hours</span><input value={hours} onChange={(e) => setHours(e.target.value)} maxLength={200} placeholder="e.g. Tue–Sun 11am–10pm" /></label>
          <label className="field"><span>Website</span><input inputMode="url" value={website} onChange={(e) => setWebsite(e.target.value)} maxLength={200} placeholder="yourspot.com" autoCapitalize="none" /></label>
          <label className="field"><span>Dishes worth ordering (one per line)</span>
            <textarea value={menu} onChange={(e) => setMenu(e.target.value)} maxLength={400} rows={3} placeholder={'Quesabirria plate\nHorchata'} />
            <Count n={menu.length} max={400} />
          </label>
        </section>

        <section className="biz-section" aria-labelledby="set-perk">
          <h2 id="set-perk" className="biz-section-title">Follower perk</h2>
          <label className="field"><span>Perk for followers who show a creator's code</span>
            <input value={perk} onChange={(e) => setPerk(e.target.value)} maxLength={80} placeholder="e.g. Free chips and salsa" aria-describedby="perk-help" />
            <Count n={perk.length} max={80} />
          </label>
          <p id="perk-help" className="note">
            This is what makes customers show the code. Without a perk, a follower has no reason to mention who sent them, and you can't count them. Keep it small and easy for staff to give, like a free side or drink. Creators see it on your offer next to their code, and it prints on your table card.
          </p>
        </section>

        <section className="biz-section" aria-labelledby="set-budget">
          <h2 id="set-budget" className="biz-section-title">Budget</h2>
          <label className="field"><span>Monthly food-credit budget ($)</span><input inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} aria-describedby="budget-help" /></label>
          <p id="budget-help" className="small muted biz-help">
            The most food you plan to give away in a month{budgetCents > 0 ? ` (${money(budgetCents)})` : ''}. It is a guide for your dashboard, which warns you when used credit plus active claims go over it. It is food at your menu prices, not a payment to On the House. On the House fees are tracked, not charged, during the pilot.
          </p>
        </section>

        <ErrorNote msg={error} />
        <button className="btn dark" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create business'}</button>
      </form>
      {editing && (
        <>
          <h2 className="section-title">For your team</h2>
          <div className="shortcut-grid">
            <Link to="/table-card" className="card pad shortcut"><strong>QR and table cards</strong><span className="small muted">Print your check-in QR code</span></Link>
            <Link to="/staff-guide" className="card pad shortcut"><strong>Staff guide</strong><span className="small muted">What servers do at the table</span></Link>
          </div>
          <button type="button" className="link-btn" onClick={startTour}>Take the tour again</button>
          <Link className="link-btn" to="/account">Account, password and support</Link>
        </>
      )}
      <button className="link-btn danger" onClick={() => supabase.auth.signOut()}>Sign out</button>
    </div>
  );
}
