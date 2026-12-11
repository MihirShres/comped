import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase, errMsg, safePhoto } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header, Logo } from '../../ui';

const COLORS = ['#B4532A', '#1E4D3B', '#3F4A32', '#1C1A17', '#1F3A5F', '#8A2846', '#5B3A21', '#C2410C'];
const CATEGORIES = ['Restaurant', 'Café', 'Bar', 'Bakery', 'Dessert', 'Food truck', 'Salon', 'Gym', 'Boutique', 'Other'];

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

  return (
    <div className="page">
      <Header title={editing ? 'Business settings' : 'Set up your business'} back={editing ? '/' : undefined} kicker={editing ? undefined : 'Comped for Business'} />
      {!editing && <p className="muted">This is what creators see when they browse your offers.</p>}
      <form className="form" onSubmit={save}>
        <div className="preview-row">
          <Logo business={{ name: name || 'Your business', brand_color: color }} size={56} />
          <div>
            <div className="row-title">{name || 'Your business'}</div>
            <div className="row-meta">{[category, neighborhood].filter(Boolean).join(' · ')}</div>
          </div>
        </div>
        <div className="field">
          <span>Cover photo</span>
          <label className="photo-picker" style={safePhoto(photo) ? { backgroundImage: `url("${safePhoto(photo)}")` } : undefined}>
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
            <span>{uploading ? 'Uploading…' : photo ? 'Change photo' : 'Add a photo of your food or space'}</span>
          </label>
        </div>
        <div className="field">
          <span>More photos (up to 6)</span>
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
        <label className="field"><span>Business name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required /></label>
        <label className="field"><span>Short description</span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} rows={2} placeholder="What you're known for, in a sentence." />
        </label>
        <label className="field"><span>Category</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        </label>
        <label className="field"><span>Neighborhood</span><input value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} placeholder="e.g. Mill Ave, Tempe" maxLength={60} /></label>
        <label className="field"><span>Address</span><input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={120} autoComplete="street-address" /></label>
        <label className="field"><span>Hours</span><input value={hours} onChange={(e) => setHours(e.target.value)} maxLength={200} placeholder="e.g. Tue–Sun 11am–10pm" /></label>
        <label className="field"><span>Website</span><input inputMode="url" value={website} onChange={(e) => setWebsite(e.target.value)} maxLength={200} placeholder="yourspot.com" autoCapitalize="none" /></label>
        <label className="field"><span>Dishes worth ordering (one per line)</span>
          <textarea value={menu} onChange={(e) => setMenu(e.target.value)} maxLength={400} rows={3} placeholder={'Quesabirria plate\nHorchata'} />
        </label>
        <label className="field"><span>Instagram handle creators should tag</span><input value={ig} onChange={(e) => setIg(e.target.value)} placeholder="@yourspot" maxLength={40} /></label>
        <div className="field">
          <span>Logo color</span>
          <div className="swatches">
            {COLORS.map((c) => (
              <button type="button" key={c} aria-label={'Color ' + c} aria-pressed={color === c} className={'swatch' + (color === c ? ' on' : '')} style={{ background: c }} onClick={() => setColor(c)} />
            ))}
          </div>
        </div>
        <label className="field"><span>Perk for followers who show a creator's code</span><input value={perk} onChange={(e) => setPerk(e.target.value)} maxLength={80} placeholder="e.g. Free chips and salsa" /></label>
        <label className="field"><span>Monthly food-credit budget ($)</span><input inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} /></label>
        <ErrorNote msg={error} />
        <button className="btn dark" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create business'}</button>
      </form>
      {editing && <Link className="link-btn" to="/account">Account, password and support</Link>}
      <button className="link-btn danger" onClick={() => supabase.auth.signOut()}>Sign out</button>
    </div>
  );
}
