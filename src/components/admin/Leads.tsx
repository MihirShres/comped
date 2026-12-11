import { useState } from 'react';
import { Empty } from '../../ui';
import { contactHref, fmtDate, type Lead } from './util';

export default function Leads({ leads, onHandle }: { leads: Lead[]; onHandle: (id: string, handled: boolean) => void }) {
  const [openOnly, setOpenOnly] = useState(false);
  const shown = openOnly ? leads.filter((l) => !l.handled) : leads;

  return (
    <div className="stack">
      <p className="small muted">People who left their details on the public pages, newest first.</p>
      <div className="chips" role="group" aria-label="Filter leads">
        <button type="button" className={'chip' + (!openOnly ? ' on' : '')} aria-pressed={!openOnly} onClick={() => setOpenOnly(false)}>All ({leads.length})</button>
        <button type="button" className={'chip' + (openOnly ? ' on' : '')} aria-pressed={openOnly} onClick={() => setOpenOnly(true)}>Not handled ({leads.filter((l) => !l.handled).length})</button>
      </div>
      {shown.map((l) => {
        const href = contactHref(l.contact);
        return (
          <div className="card pad" key={l.id}>
            <div className="row-between">
              <div>
                <div className="row-title">{l.name}</div>
                <div className="row-meta">{[l.business_name, l.area, fmtDate(l.created_at)].filter(Boolean).join(' · ')}</div>
              </div>
              <span className={'pill ' + (l.kind === 'restaurant' ? 'pill-submitted' : 'pill-booked')}>{l.kind === 'restaurant' ? 'Restaurant' : 'Creator'}</span>
            </div>
            {href ? <a className="admin-link" href={href}>{l.contact}</a> : <div className="admin-body">{l.contact}</div>}
            {l.note && <p className="admin-body">{l.note}</p>}
            <label className="check">
              <input type="checkbox" checked={l.handled} onChange={(e) => onHandle(l.id, e.target.checked)} />
              <span>Handled</span>
            </label>
          </div>
        );
      })}
      {shown.length === 0 && <Empty title={leads.length ? 'All leads are handled' : 'No leads yet'} body="Details left on the restaurant and creator pages show up here." />}
    </div>
  );
}
