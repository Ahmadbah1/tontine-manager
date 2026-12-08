'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { typeLabels, frequencyLabels } from '@/lib/utils';

export default function CreateGroupForm() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [type, setType] = useState('rotative');
  const [frequency, setFrequency] = useState('monthly');

  async function submit(event) {
    event.preventDefault(); setLoading(true); setError('');
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    if (!payload.custom_interval_days) delete payload.custom_interval_days;
    if (!payload.end_date) delete payload.end_date;
    try {
      const { data, error: rpcError } = await supabase.rpc('create_tontine', { p_payload: payload });
      if (rpcError) throw rpcError;
      router.push(`/tontines/${data}`); router.refresh();
    } catch (err) { setError(err.message || 'Impossible de créer la tontine.'); setLoading(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2"><span className="label">Nom de la tontine</span><input className="input" name="name" required minLength={2} placeholder="Ex. Tontine des femmes de Bonapriso" /></label>
        <label><span className="label">Type</span><select className="input" name="type" value={type} onChange={(e) => setType(e.target.value)}>{Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label><span className="label">Montant par cotisation (FCFA)</span><input className="input" name="contribution_amount" type="number" min={1} step={1} required placeholder="50000" /></label>
        <label><span className="label">Fréquence</span><select className="input" name="frequency" value={frequency} onChange={(e) => setFrequency(e.target.value)}>{Object.entries(frequencyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        {frequency === 'custom' && <label><span className="label">Intervalle personnalisé (jours)</span><input className="input" name="custom_interval_days" type="number" min={1} max={365} required /></label>}
        <label><span className="label">Nombre de participants</span><input className="input" name="max_members" type="number" min={2} max={500} defaultValue={10} required /></label>
        <label><span className="label">Date de démarrage</span><input className="input" name="start_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required /></label>
        <label><span className="label">Date de fin estimée</span><input className="input" name="end_date" type="date" /></label>
        <label><span className="label">Mode de distribution</span><select className="input" name="distribution_mode" defaultValue="manual"><option value="manual">Ordre manuel</option><option value="random">Tirage au sort</option><option value="agreement">Accord des membres</option></select></label>
        <label><span className="label">Adhésion</span><select className="input" name="join_mode" defaultValue="approval"><option value="approval">Validation de l’administrateur</option><option value="open">Adhésion libre par code</option></select></label>
        <label className="sm:col-span-2"><span className="label">Objectif</span><input className="input" name="purpose" placeholder="Ex. Financer un fonds de commerce" /></label>
        <label className="sm:col-span-2"><span className="label">Description</span><textarea className="input" name="description" rows={3} placeholder="Présentez le groupe et son fonctionnement" /></label>
        <label className="sm:col-span-2"><span className="label">Règlement intérieur</span><textarea className="input" name="rules" rows={4} placeholder="Horaires, pénalités, conditions de retrait…" /></label>
        <label className="sm:col-span-2"><span className="label">Conditions d’adhésion</span><textarea className="input" name="join_conditions" rows={2} placeholder="Ex. Résider à Douala, accepter le règlement…" /></label>
      </div>
      {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      <button className="btn w-full sm:w-auto" disabled={loading}>{loading ? <Loader2 className="animate-spin" size={18} /> : <Plus size={18} />}Créer la tontine</button>
    </form>
  );
}
