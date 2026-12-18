import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase, errMsg, money, safePhoto } from '../../lib';
import { useAuth } from '../../auth';
import { ErrorNote, Header, InstallHint, Rating, Thumb, Verified } from '../../ui';
import { startTour } from '../../tour';
import { CreatorsEyeCard } from '../../components/business/shared';
import AddressInput, { findSpot, type Hit } from '../../components/business/AddressInput';

// New restaurants get the brand green. The color picker was removed: it only tinted the initials badge.
const DEFAULT_COLOR = '#1E4D3B';
const CATEGORIES = ['Restaurant', 'Café', 'Bar', 'Bakery', 'Dessert', 'Food truck', 'Salon', 'Gym', 'Boutique', 'Other'];

// The short place line on a listing ("Tempe"). Taken from the picked address, or from the city typed after the first comma.
const areaOf = (address: string, picked: string) => {
  const parts = address.split(',').map((x) => x.trim()).filter(Boolean);
  const typed = parts.length > 1 ? parts[1].replace(/\s+[A-Z]{2}(\s+\d{5}(-\d{4})?)?$/, '') : '';
  return (picked.trim() || typed).slice(0, 60);
};

const Count = ({ n, max }: { n: number; max: number }) => <span className="biz-counter">{n}/{max}</span>;

export default function BusinessSetup({ editing = false }: { editing?: boolean }) {
  const { profile, business, refresh } = useAuth();
  const nav = useNavigate();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Restaurant');
  const [neighborhood, setNeighborhood] = useState('');
  const [address, setAddress] = useState('');
  const [spot, setSpot] = useState<{ lat: number; lng: number } | null>(null); // where the address is on the map
  const [ig, setIg] = useState('');
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [budget, setBudget] = useState('500');
  const [description, setDescription] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [hours, setHours] = useState('');
  const [website, setWebsite] = useState('');
  const [menu, setMenu] = useState('');
  const [gallery, setGallery] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (!business) return;
    setName(business.name);
    setCategory(business.category);
    setNeighborhood(business.neighborhood);
    setAddress(business.address);
    setSpot(business.lat != null && business.lng != null ? { lat: business.lat, lng: business.lng } : null);
    setIg(business.instagram_handle);
    setColor(business.brand_color);
    setBudget(String(Math.round(business.monthly_budget_cents / 100)));
    setDescription(business.description ?? '');
    setPhoto(business.photo_url);
    setHours(business.hours ?? '');
    setWebsite(business.website ?? '');
    setMenu(business.menu_highlights ?? '');
    setGallery(business.gallery ?? []);
  }, [business]);

  const IG_OK = /^@?[A-Za-z0-9._]{1,30}$/;

  // First-time setup asks one thing per screen. Everything else waits in Settings.
  function next(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (step === 0 && name.trim().length < 2) return setError('Type your restaurant’s name.');
    if (step === 1 && address.trim().length < 5) return setError('Type the street address, so creators can find you.');
    if (step === 2 && !IG_OK.test(ig.trim())) return setError('Type your Instagram handle, like @yourspot. Letters, numbers, dots and underscores only.');
    if (step < 3) return setStep(step + 1);
    save(e);
  }

  const pickAddress = (h: Hit) => { setNeighborhood(h.area); setSpot(h.lat != null && h.lng != null ? { lat: h.lat, lng: h.lng } : null); };

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (name.trim().length < 2) return setError('Type your restaurant’s name.');
    if (!IG_OK.test(ig.trim())) return setError('Type your Instagram handle, like @yourspot. Letters, numbers, dots and underscores only.');
    if (address.trim().length < 5) return setError('Type the street address, so creators can find you.');
    const site = website.trim() ? (/^https:\/\//i.test(website.trim()) ? website.trim() : 'https://' + website.trim().replace(/^http:\/\//i, '')) : '';
    setBusy(true);
    setError(null);
    // The map needs a position. If the address was typed, not picked, look it up once here.
    const at = spot ?? await findSpot(address.trim());
    const row = {
      name: name.trim(),
      category,
      neighborhood: areaOf(address, neighborhood),
      address: address.trim(),
      lat: at?.lat ?? null,
      lng: at?.lng ?? null,
      instagram_handle: ig.trim().replace(/^@/, ''),
      brand_color: color,
      monthly_budget_cents: Math.max(0, Math.round(parseFloat(budget || '0') * 100)),
      description: description.trim(),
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
  const tag = ig.trim() ? '@' + ig.trim().replace(/^@/, '') : name.trim() || 'your restaurant';

  const eye = (chip?: string) => (
    <CreatorsEyeCard chip={chip} business={{ name, brand_color: color, photo_url: photo, category, neighborhood: areaOf(address, neighborhood), verified: business?.verified, rating_avg: business?.rating_avg ?? null, rating_count: business?.rating_count ?? 0 }}>
      {description.trim() && <div className="biz-quote">{description.trim()}</div>}
      {hours.trim() && <div className="card-meta">{hours.trim()}</div>}
      {dishes.length > 0 && <div className="tags biz-tags">{dishes.slice(0, 4).map((d) => <span key={d}>{d}</span>)}</div>}
      <div className="card-meta">Tag {tag.startsWith('@') ? tag : '@yourspot'} in every post</div>
    </CreatorsEyeCard>
  );

  if (!editing) {
    return (
      <div className="page biz-wiz">
        <div className="biz-wiz-top">
          {step > 0 ? <button type="button" className="link-btn back" onClick={() => { setError(null); setStep(step - 1); }}>Back</button> : <span />}
          <span className="biz-wiz-count">Step {step + 1} of 4</span>
        </div>
        <div className="biz-dots" aria-hidden="true">{[0, 1, 2, 3].map((i) => <i key={i} className={i <= step ? 'on' : ''} />)}</div>
        <form className="form biz-wiz-form" onSubmit={next} noValidate>
          {step === 0 && (
            <>
              <h1 className="biz-wiz-q">What’s your restaurant called?</h1>
              <label className="field"><span className="sr-only">Restaurant name</span>
                <input className="biz-big-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Restaurant name" autoFocus />
              </label>
            </>
          )}
          {step === 1 && (
            <>
              <h1 className="biz-wiz-q">Where is it?</h1>
              <label className="field"><span>Street address</span>
                <AddressInput className="biz-big-input" value={address} onChange={(v) => { setAddress(v); setNeighborhood(''); setSpot(null); }} onPick={pickAddress} autoFocus />
              </label>
              <p className="small muted">Start typing and pick your address from the list. If it isn’t there, just type it in full.</p>
            </>
          )}
          {step === 2 && (
            <>
              <h1 className="biz-wiz-q">What’s your Instagram?</h1>
              <label className="field"><span className="sr-only">Instagram handle</span>
                <input className="biz-big-input" value={ig} onChange={(e) => setIg(e.target.value)} placeholder="@yourspot" maxLength={40} autoCapitalize="none" autoCorrect="off" autoFocus />
              </label>
              <p className="small muted">Creators tag it in every post, so check the spelling.</p>
            </>
          )}
          {step === 3 && (
            <>
              <h1 className="biz-wiz-q">This is how creators will see you</h1>
              {eye('Free meal for a post')}
              <p className="small muted">You can add your own photo, hours and dishes any time in Settings.</p>
            </>
          )}
          <ErrorNote msg={error} />
          <button className="btn brand-btn" disabled={busy}>{busy ? 'Saving…' : step < 3 ? 'Next' : 'Looks good'}</button>
        </form>
        {step === 0 && <p className="small muted center-text">Three quick steps. Photos, hours and the rest can wait until later in Settings.</p>}
        {step === 0 && <Link className="btn secondary" to="/how-it-works">Watch how it works (1 minute)</Link>}
        <button className="link-btn center-text" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>
    );
  }

  // Only offer Save once something has been changed.
  const dirty = !!business && (
    name !== business.name || category !== business.category || address !== business.address || ig !== business.instagram_handle
    || budget !== String(Math.round(business.monthly_budget_cents / 100)) || description !== (business.description ?? '') || photo !== business.photo_url
    || hours !== (business.hours ?? '') || website !== (business.website ?? '') || menu !== (business.menu_highlights ?? '')
    || gallery.join('|') !== (business.gallery ?? []).join('|'));
  const area = areaOf(address, neighborhood);

  return (
    <div className="page">
      <Header title="Settings" back="/" />

      <section className="pf-head">
        <Thumb business={{ name, brand_color: color, photo_url: photo, category }} size={64} />
        <div className="pf-who">
          <div className="pf-name">{name || 'Your restaurant'} <Verified on={business?.verified} /></div>
          <div className="pf-meta">{ig.trim() ? '@' + ig.trim().replace(/^@/, '') : 'No Instagram yet'}{area ? ` · ${area}` : ''}</div>
          <Rating avg={business?.rating_avg ?? null} count={business?.rating_count ?? 0} />
        </div>
      </section>

      <form className="form" onSubmit={save} noValidate>
        <div className="pf-group">
          <details className="pf-fold">
            <summary>How creators see you</summary>
            <div className="pf-fold-body">{eye()}</div>
          </details>
          <details className="pf-fold">
            <summary>Name, address and Instagram</summary>
            <div className="pf-fold-body">
              <label className="field"><span>Restaurant name</span><input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></label>
              <label className="field"><span>Street address</span><AddressInput value={address} onChange={(v) => { setAddress(v); setNeighborhood(''); setSpot(null); }} onPick={pickAddress} /></label>
              <label className="field"><span>Instagram handle creators tag</span><input value={ig} onChange={(e) => setIg(e.target.value)} placeholder="@yourspot" maxLength={40} autoCapitalize="none" autoCorrect="off" /></label>
              <p className="small muted">Every post has to start with “Free meal from {tag} #ad #shakeonit”.</p>
            </div>
          </details>
          <details className="pf-fold">
            <summary>Photos<span className="pf-sum">{(photo ? 1 : 0) + gallery.length}</span></summary>
            <div className="pf-fold-body">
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
              <p className="small muted">JPG, PNG or WebP, under 5 MB each.</p>
            </div>
          </details>
          <details className="pf-fold">
            <summary>Hours, dishes and details</summary>
            <div className="pf-fold-body">
              <label className="field"><span>Type of place</span>
                <select value={category} onChange={(e) => setCategory(e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
              </label>
              <label className="field"><span>Hours</span><input value={hours} onChange={(e) => setHours(e.target.value)} maxLength={200} placeholder="e.g. Tue–Sun 11am–10pm" /></label>
              <label className="field"><span>Short description</span>
                <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} rows={2} placeholder="What you're known for, in a sentence." />
                <Count n={description.length} max={300} />
              </label>
              <label className="field"><span>Dishes worth ordering (one per line)</span>
                <textarea value={menu} onChange={(e) => setMenu(e.target.value)} maxLength={400} rows={3} placeholder={'Quesabirria plate\nHorchata'} />
                <Count n={menu.length} max={400} />
              </label>
              <label className="field"><span>Website</span><input inputMode="url" value={website} onChange={(e) => setWebsite(e.target.value)} maxLength={200} placeholder="yourspot.com" autoCapitalize="none" /></label>
            </div>
          </details>
          <details className="pf-fold">
            <summary>Monthly food budget<span className="pf-sum">{budgetCents > 0 ? money(budgetCents) : 'None'}</span></summary>
            <div className="pf-fold-body">
              <label className="field"><span>Most food to give away in a month ($)</span><input inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} /></label>
              <p className="small muted">A guide only. Home warns you if you go over it. It’s food at your menu prices, not a payment to Shake On It.</p>
            </div>
          </details>
        </div>

        <ErrorNote msg={error} />
        {dirty && <button className="btn brand-btn" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>}
      </form>

      <div className="pf-group">
        <Link className="pf-row" to="/table-card">QR card</Link>
        <Link className="pf-row" to="/staff-guide">Staff guide</Link>
        <Link className="pf-row" to="/how-it-works">How it works</Link>
        <button type="button" className="pf-row" onClick={startTour}>Take the tour again</button>
        <Link className="pf-row" to="/feedback">Send feedback or a question</Link>
      </div>

      <div className="pf-group">
        <Link className="pf-row" to="/account">Account and password</Link>
        <button type="button" className="pf-row danger" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>

      <InstallHint />
    </div>
  );
}
