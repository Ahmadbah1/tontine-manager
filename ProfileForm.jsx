'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, LogOut, Save } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { normalizePhone } from '@/lib/utils';

export default function ProfileForm({ user, profile }) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault(); setLoading(true); setError(''); setMessage('');
    const form = new FormData(event.currentTarget);
    const payload = {
      first_name: String(form.get('first_name') || '').trim(),
      last_name: String(form.get('last_name') || '').trim(),
      phone: normalizePhone(form.get('phone')) || null,
      email: String(form.get('email') || '').trim() || null,
      avatar_url: String(form.get('avatar_url') || '').trim() || null,
    };
    const authData = { ...user.user_metadata, phone: payload.phone };
    const authUpdate = { data: authData };
    if (payload.email && payload.email !== profile.email) authUpdate.email = payload.email;
    const { error: authError } = await supabase.auth.updateUser(authUpdate);
    if (authError) { setError(authError.message); setLoading(false); return; }
    const { error: updateError } = await supabase.from('profiles').update(payload).eq('id', user.id);
    if (updateError) setError(updateError.message); else { setMessage('Profil mis à jour.'); router.refresh(); }
    setLoading(false);
  }

  async function password(event) {
    event.preventDefault(); setLoading(true); setError(''); setMessage('');
    const form = new FormData(event.currentTarget);
    if (form.get('password') !== form.get('confirm')) { setError('Les mots de passe ne correspondent pas.'); setLoading(false); return; }
    const { error: passwordError } = await supabase.auth.updateUser({ password: form.get('password') });
    if (passwordError) setError(passwordError.message); else setMessage('Mot de passe mis à jour.');
    setLoading(false);
  }

  async function logout() { await supabase.auth.signOut(); router.push('/login'); router.refresh(); }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_.8fr]">
      <form onSubmit={save} className="card space-y-4">
        <div><h2 className="text-lg font-bold">Informations personnelles</h2><p className="text-sm text-slate-500">Votre code membre est <span className="font-mono font-bold text-sky-700">{profile.member_code}</span>.</p></div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label><span className="label">Prénom</span><input className="input" name="first_name" defaultValue={profile.first_name} required /></label>
          <label><span className="label">Nom</span><input className="input" name="last_name" defaultValue={profile.last_name} required /></label>
          <label><span className="label">Téléphone</span><input className="input" name="phone" defaultValue={profile.phone || ''} placeholder="699 11 22 33" /></label>
          <label><span className="label">E-mail</span><input className="input" type="email" name="email" defaultValue={profile.email || ''} /></label>
          <label className="sm:col-span-2"><span className="label">URL de la photo de profil</span><input className="input" name="avatar_url" defaultValue={profile.avatar_url || ''} placeholder="https://…" /></label>
        </div>
        {message && <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{message}</div>}
        {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        <button className="btn" disabled={loading}>{loading ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}Enregistrer</button>
      </form>
      <div className="space-y-6">
        <form onSubmit={password} className="card space-y-4"><h2 className="text-lg font-bold">Sécurité</h2><label><span className="label">Nouveau mot de passe</span><input className="input" type="password" name="password" minLength={8} required /></label><label><span className="label">Confirmation</span><input className="input" type="password" name="confirm" minLength={8} required /></label><button className="btn-secondary w-full" disabled={loading}>Mettre à jour le mot de passe</button></form>
        <div className="card"><h2 className="text-lg font-bold">Session</h2><p className="mt-1 text-sm text-slate-500">Déconnectez-vous sur les appareils partagés.</p><button onClick={logout} className="btn-secondary mt-4 w-full text-red-600"><LogOut size={18} />Se déconnecter</button></div>
      </div>
    </div>
  );
}
