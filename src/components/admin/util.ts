import type { ClaimStatus, Profile } from '../../lib';

export type AdminProfile = Profile & { created_at?: string };

export interface ReportClaim {
  status: ClaimStatus;
  profiles?: { handle: string | null; full_name: string } | null;
  businesses?: { name: string } | null;
}
export interface Report {
  id: string;
  claim_id: string | null;
  body: string;
  topic?: 'idea' | 'question' | 'problem' | 'other' | null;
  resolved: boolean;
  created_at: string;
  profiles?: { handle: string | null; full_name: string; role: string } | null;
  claims?: ReportClaim | null;
}
export interface Req { id: string; name: string; area: string; created_at: string }
export interface Lead {
  id: string;
  kind: 'restaurant' | 'creator';
  name: string;
  business_name: string | null;
  contact: string;
  area: string | null;
  note: string | null;
  handled: boolean;
  created_at: string;
}

export type Tab = 'overview' | 'creators' | 'businesses' | 'visits' | 'reports' | 'leads' | 'announce' | 'requests';
export type CreatorFilter = 'all' | 'unverified' | 'strikes' | 'suspended';
export type VisitFilter = 'all' | 'stuck' | ClaimStatus;

export const DELETE_PREFIX = '[Delete my account]';
export const HOURS_48 = 48 * 3600_000;

export const fmtDate = (iso?: string | null) => {
  if (!iso) return 'unknown';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? 'unknown' : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
};

// A post that has waited in review for more than 48 hours.
export const isStuck = (c: { status: ClaimStatus; submitted_at: string | null }) =>
  c.status === 'submitted' && !!c.submitted_at && Date.now() - new Date(c.submitted_at).getTime() > HOURS_48;

// Case-insensitive match of every search word against the given text parts.
export const matches = (query: string, parts: (string | number | null | undefined)[]) => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = parts.filter((p) => p != null).join(' ').toLowerCase();
  return words.every((w) => text.includes(w.replace(/^@/, '')) || text.includes(w));
};

// mailto: or tel: link for a lead's contact, or null when it looks like neither.
export const contactHref = (contact: string) => {
  const c = contact.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return 'mailto:' + c;
  if (/^[+\d][\d\s().-]*$/.test(c) && c.replace(/\D/g, '').length >= 7) return 'tel:' + c.replace(/[^\d+]/g, '');
  return null;
};

const cell = (v: unknown) => {
  let s = v == null ? '' : String(v);
  // Stop spreadsheet apps from treating user-entered text as a formula.
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

export function downloadCsv(filename: string, header: string[], rows: unknown[][]) {
  const text = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const today = () => new Date().toISOString().slice(0, 10);
