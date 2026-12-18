import { fmtWhen, STATUS_LABEL } from '../../lib';
import { Empty } from '../../ui';
import { DELETE_PREFIX, type Report } from './util';

const TOPIC_LABEL = { idea: 'Idea', question: 'Question', problem: 'Problem', other: 'Something else' } as const;

function ReportCard({ r, onResolve }: { r: Report; onResolve: (id: string) => void }) {
  const deletion = !r.claim_id && r.body.startsWith(DELETE_PREFIX);
  const who = r.profiles?.handle ? '@' + r.profiles.handle : r.profiles?.full_name || 'Unknown user';
  const v = r.claims;
  return (
    <div className="card pad">
      <div className="row-between">
        <div className="row-meta">{who}{r.profiles?.role ? ` (${r.profiles.role === 'business' ? 'restaurant' : 'creator'})` : ''} · {fmtWhen(r.created_at)}</div>
        <span className={'pill ' + (r.resolved ? 'pill-approved' : 'pill-changes_requested')}>{r.resolved ? 'Resolved' : 'Open'}</span>
      </div>
      {deletion && (
        <div>
          <span className="pill pill-flag">Deletion request</span>
          <p className="small muted">Deletion is done by hand. Remove the account and its data within 30 days, then mark this resolved.</p>
        </div>
      )}
      {!r.claim_id && !deletion && r.topic && <div><span className="pill">{TOPIC_LABEL[r.topic]}</span></div>}
      {r.claim_id && (
        <div className="row-meta">
          {v
            ? <>Visit: {v.profiles?.handle ? '@' + v.profiles.handle : v.profiles?.full_name || 'creator'} at {v.businesses?.name ?? 'unknown business'} · status: {STATUS_LABEL[v.status] ?? v.status}</>
            : 'Visit details could not be loaded.'}
        </div>
      )}
      <p className="admin-body">{r.body}</p>
      {!r.resolved && <div className="btn-row"><button type="button" className="btn small secondary" onClick={() => onResolve(r.id)}>Mark resolved</button></div>}
    </div>
  );
}

export default function Reports({ reports, onResolve }: { reports: Report[]; onResolve: (id: string) => void }) {
  const support = reports.filter((r) => !r.claim_id);
  const visit = reports.filter((r) => r.claim_id);
  const open = (list: Report[]) => list.filter((r) => !r.resolved).length;

  if (reports.length === 0) return <Empty title="No reports" body="Feedback, support messages and problems reported on a visit show up here." />;
  return (
    <div className="stack">
      <h2 className="admin-sub">Feedback and support ({open(support)} open)</h2>
      <p className="small muted">Each new message is also emailed to goshakeonit@gmail.com.</p>
      {support.map((r) => <ReportCard key={r.id} r={r} onResolve={onResolve} />)}
      {support.length === 0 && <p className="muted">No feedback yet.</p>}

      <h2 className="admin-sub">Visit reports ({open(visit)} open)</h2>
      {visit.map((r) => <ReportCard key={r.id} r={r} onResolve={onResolve} />)}
      {visit.length === 0 && <p className="muted">No visit reports.</p>}
    </div>
  );
}
