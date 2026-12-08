'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2 } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

export default function JoinGroupForm() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function submit(event) {
    event.preventDefault(); setLoading(true); setError(''); setSuccess('');
    const code = new FormData(event.currentTarget).get('code');
    const { data, error: rpcError } = await supabase.rpc('join_tontine', { p_code: code });
    if (rpcError) setError(rpcError.message);
    else { setSuccess('Demande enregistrée. Consultez son statut dans vos tontines.'); router.push('/tontines'); router.refresh(); }
    setLoading(false);
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <label><span className="label">Code d’invitation</span><div className="relative"><KeyRound className="pointer-events-none absolute left-3 top-3 text-slate-400" size={18} /><input className="input pl-10 uppercase" name="code" required minLength={6} placeholder="EX : A1B2C3D4" /></div></label>
      {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {success && <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{success}</div>}
      <button className="btn w-full" disabled={loading}>{loading && <Loader2 className="animate-spin" size={18} />}Rejoindre la tontine</button>
    </form>
  );
}
