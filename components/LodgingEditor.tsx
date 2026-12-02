'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { Lodging } from '@/lib/config';
import { validateLodgings } from '@/lib/lodgings';

const textFields = [
  ['name', 'Property name', 'text'], ['address', 'Address', 'text'],
  ['reservationNumber', 'Reservation number', 'text'], ['registeredGuest', 'Registered guest', 'text'],
  ['roomType', 'Room / accommodation type', 'text'], ['maximumCapacity', 'Maximum guests', 'number'],
  ['checkIn', 'Check-in date', 'date'], ['checkInTime', 'Check-in time', 'time'],
  ['checkOut', 'Check-out date', 'date'], ['checkOutTime', 'Check-out time', 'time'],
  ['bookingUrl', 'Property / booking URL', 'url'],
] as const;
const blank: Lodging = { name: '', type: 'resort', address: '', description: '', imageUrls: [], highlights: [] };
const inputClass = 'w-full rounded-lg border p-3 bg-[var(--bg-card)] text-[var(--text-primary)] border-[var(--border)]';

export default function LodgingEditor({ lodgings }: { lodgings: Lodging[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Lodging[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  function update(index: number, field: string, value: unknown) {
    setDraft(current => current.map((lodging, i) => i === index ? { ...lodging, [field]: value } : lodging));
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    setBusy(true);
    try {
      const clean = validateLodgings(draft);
      const response = await fetch('/api/lodgings/', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lodgings: clean }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save lodging details.');
      setEditing(false);
      setMessage('Stay details saved.');
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save lodging details.');
    } finally { setBusy(false); }
  }
  return <section className="card space-y-4" aria-label="Edit stay details">
    {message && <p role="status">{message}</p>}
    {!editing ? <button className="btn btn-secondary" onClick={() => { setDraft(structuredClone(lodgings).map(lodging => ({ ...lodging, imageUrls: Array.isArray(lodging.imageUrls) ? lodging.imageUrls : String(lodging.imageUrls || '').split(','), highlights: (lodging.highlights ?? []).map(h => typeof h === 'string' ? h : Object.entries(h).map(([k, v]) => `${k}: ${v}`).join(', ')) }))); setEditing(true); setMessage(''); }}>Edit stay details</button> : <form onSubmit={save} className="space-y-6">
      <h2 className="font-display text-2xl font-semibold">Edit stay details</h2>
      <fieldset disabled={busy} className="space-y-6">
        {draft.map((lodging, index) => <fieldset key={index} className="border border-[var(--border)] rounded-xl p-4 space-y-4 min-w-0">
          <legend className="px-2 font-semibold">Property {index + 1}</legend>
          <div className="grid sm:grid-cols-2 gap-4">
            {textFields.map(([field, label, type]) => <label key={field} className="block text-sm">{label}
              <input className={inputClass} type={type} required={field === 'name'} min={type === 'number' ? 1 : undefined} max={type === 'number' ? 1000 : undefined} maxLength={1000} value={lodging[field] ?? ''} onChange={e => update(index, field, type === 'number' ? (e.target.value ? Number(e.target.value) : undefined) : e.target.value)} />
            </label>)}
            <label className="block text-sm">Property type<select className={inputClass} value={lodging.type} onChange={e => update(index, 'type', e.target.value)}>
              {['hotel', 'airbnb', 'vrbo', 'house', 'resort', 'hostel', 'other'].map(type => <option key={type} value={type}>{type}</option>)}
            </select></label>
          </div>
          <label className="block text-sm">Description<textarea className={inputClass} rows={5} maxLength={5000} value={lodging.description} onChange={e => update(index, 'description', e.target.value)} /></label>
          <label className="block text-sm">Guest names<textarea className={inputClass} rows={3} maxLength={5000} value={lodging.guestNames ?? ''} onChange={e => update(index, 'guestNames', e.target.value)} /></label>
          <label className="block text-sm">Highlights (one per line)<textarea className={inputClass} rows={4} value={lodging.highlights.map(h => typeof h === 'string' ? h : Object.entries(h).map(([k, v]) => `${k}: ${v}`).join(', ')).join('\n')} onChange={e => update(index, 'highlights', e.target.value.split('\n'))} /></label>
          <label className="block text-sm">Image URLs (one per line)<textarea className={inputClass} rows={4} value={Array.isArray(lodging.imageUrls) ? lodging.imageUrls.join('\n') : lodging.imageUrls} onChange={e => update(index, 'imageUrls', e.target.value.split('\n'))} /></label>
          <button type="button" className="btn btn-secondary" onClick={() => setDraft(current => current.filter((_, i) => i !== index))}>Remove property {index + 1}</button>
        </fieldset>)}
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-secondary" disabled={draft.length >= 20} onClick={() => setDraft(current => [...current, structuredClone(blank)])}>Add property</button>
          <button type="submit" className="btn btn-primary">{busy ? 'Saving…' : 'Save stay details'}</button>
          <button type="button" className="btn btn-secondary" onClick={() => { setEditing(false); setMessage(''); }}>Cancel</button>
        </div>
      </fieldset>
    </form>}
  </section>;
}
