'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, LockKeyhole, Mail, Phone, UserRound } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { normalizePhone } from '@/lib/utils';
import Logo from './Logo';

export default function AuthForm({ initialMode = 'login' }) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [mode, setMode] = useState(initialMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '', email: '', password: '', confirm: '', identifier: '' });

  function update(key, value) { setForm((prev) => ({ ...prev, [key]: value })); }

  async function submit(event) {
    event.preventDefault();
    setError(''); setSuccess(''); setLoading(true);
    try {
      if (mode === 'signup') {
        if (form.password !== form.confirm) throw new Error('Les mots de passe ne correspondent pas.');
        if (form.password.length < 8) throw new Error('Le mot de passe doit contenir au moins 8 caractères.');
        const phone = normalizePhone(form.phone);
        if (!/^\+237[2369]\d{8}$/.test(phone)) throw new Error('Saisissez un numéro camerounais valide, exemple : 699 11 22 33.');
        const email = form.email.trim();
        const authEmail = email || `${phone.replace('+', '')}@tontine.local`;
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: authEmail,
          password: form.password,
          options: { data: { first_name: form.firstName.trim(), last_name: form.lastName.trim(), phone, email: email || null } },
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          const { error: signInError } = await supabase.auth.signInWithPassword({ email: authEmail, password: form.password });
          if (signInError) throw signInError;
        }
        router.push('/tableau-de-bord'); router.refresh();
      } else if (mode === 'reset') {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(form.email.trim(), { redirectTo: `${window.location.origin}/login?mode=update` });
        if (resetError) throw resetError;
        setSuccess('Si un compte existe avec cet e-mail, un lien de réinitialisation a été envoyé.');
      } else if (mode === 'update') {
        if (form.password !== form.confirm) throw new Error('Les mots de passe ne correspondent pas.');
        if (form.password.length < 8) throw new Error('Le mot de passe doit contenir au moins 8 caractères.');
        const { error: updateError } = await supabase.auth.updateUser({ password: form.password });
        if (updateError) throw updateError;
        router.push('/tableau-de-bord'); router.refresh();
      } else {
        const { data: loginData, error: loginError } = await supabase.functions.invoke('login-identifier', {
          body: { identifier: form.identifier.trim(), password: form.password },
        });
        if (loginError || !loginData?.session) throw new Error(loginData?.error || 'Identifiants incorrects. Vérifiez votre téléphone/e-mail et votre mot de passe.');
        await supabase.auth.setSession({ access_token: loginData.session.access_token, refresh_token: loginData.session.refresh_token });
        router.push('/tableau-de-bord'); router.refresh();
      }
    } catch (err) {
      setError(err.message || 'Une erreur est survenue.');
    } finally { setLoading(false); }
  }

  const isSignup = mode === 'signup';
  const isReset = mode === 'reset';
  const isUpdate = mode === 'update';

  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="hidden bg-slate-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Logo light />
        <div className="max-w-lg">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[.2em] text-sky-300">La confiance, en toute clarté</p>
          <h1 className="text-4xl font-black leading-tight">Votre tontine, vos cotisations et votre caisse dans un seul espace.</h1>
          <p className="mt-5 text-lg leading-relaxed text-slate-300">Pensé pour les réalités camerounaises : Mobile Money, espèces, virements, calendrier de passage et transparence financière.</p>
        </div>
        <p className="text-sm text-slate-400">TontineManager CM — édition 2026</p>
      </section>
      <section className="flex items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden"><Logo /></div>
          <div className="mb-7">
            <h2 className="text-3xl font-black">{isSignup ? 'Créer votre compte' : isReset ? 'Mot de passe oublié' : isUpdate ? 'Nouveau mot de passe' : 'Se connecter'}</h2>
            <p className="mt-2 text-sm text-slate-500">{isSignup ? 'Gratuit, simple et sécurisé.' : isReset ? 'Recevez un lien par e-mail.' : isUpdate ? 'Choisissez un mot de passe robuste.' : 'Accédez à vos tontines et à votre historique.'}</p>
          </div>
          <form onSubmit={submit} className="space-y-4">
            {isSignup && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label><span className="label">Prénom</span><input className="input" required value={form.firstName} onChange={(e) => update('firstName', e.target.value)} placeholder="Ahmad" /></label>
                <label><span className="label">Nom</span><input className="input" required value={form.lastName} onChange={(e) => update('lastName', e.target.value)} placeholder="Bah" /></label>
              </div>
            )}
            {isSignup && (
              <label><span className="label">Téléphone camerounais</span><div className="relative"><Phone className="pointer-events-none absolute left-3 top-3 text-slate-400" size={18} /><input className="input pl-10" required value={form.phone} onChange={(e) => update('phone', e.target.value)} placeholder="699 11 22 33" inputMode="tel" /></div></label>
            )}
            {isSignup && (
              <label><span className="label">E-mail <span className="font-normal text-slate-400">(facultatif)</span></span><div className="relative"><Mail className="pointer-events-none absolute left-3 top-3 text-slate-400" size={18} /><input className="input pl-10" type="email" value={form.email} onChange={(e) => update('email', e.target.value)} placeholder="vous@exemple.cm" /></div></label>
            )}
            {mode === 'login' && (
              <label><span className="label">Téléphone ou e-mail</span><div className="relative"><UserRound className="pointer-events-none absolute left-3 top-3 text-slate-400" size={18} /><input className="input pl-10" required value={form.identifier} onChange={(e) => update('identifier', e.target.value)} placeholder="699 11 22 33 ou vous@exemple.cm" /></div></label>
            )}
            {isReset && (
              <label><span className="label">E-mail</span><input className="input" type="email" required value={form.email} onChange={(e) => update('email', e.target.value)} placeholder="vous@exemple.cm" /></label>
            )}
            {!isReset && (
              <label><span className="label">Mot de passe</span><div className="relative"><LockKeyhole className="pointer-events-none absolute left-3 top-3 text-slate-400" size={18} /><input className="input pl-10" type="password" required minLength={8} value={form.password} onChange={(e) => update('password', e.target.value)} placeholder="8 caractères minimum" /></div></label>
            )}
            {(isSignup || isUpdate) && (
              <label><span className="label">Confirmer le mot de passe</span><input className="input" type="password" required minLength={8} value={form.confirm} onChange={(e) => update('confirm', e.target.value)} placeholder="Confirmation" /></label>
            )}
            {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}
            {success && <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{success}</div>}
            <button className="btn w-full" disabled={loading}>{loading && <Loader2 className="animate-spin" size={18} />}{isSignup ? 'Créer mon compte' : isReset ? 'Envoyer le lien' : isUpdate ? 'Mettre à jour' : 'Se connecter'}</button>
          </form>
          <div className="mt-6 space-y-2 text-center text-sm text-slate-500">
            {mode === 'login' && (<><button className="font-semibold text-sky-700 hover:underline" onClick={() => { setMode('reset'); setError(''); }}>Mot de passe oublié ?</button><p>Pas encore de compte ? <Link href="/inscription" className="font-semibold text-sky-700 hover:underline">Créer un compte</Link></p></>)}
            {isSignup && <p>Déjà inscrit ? <Link href="/login" className="font-semibold text-sky-700 hover:underline">Se connecter</Link></p>}
            {(isReset || isUpdate) && <p><Link href="/login" className="font-semibold text-sky-700 hover:underline">Retour à la connexion</Link></p>}
          </div>
          <p className="mt-8 rounded-xl bg-slate-100 p-3 text-center text-xs leading-relaxed text-slate-500">Vos données sont cloisonnées : vous ne voyez que les tontines dont vous êtes membre.</p>
        </div>
      </section>
    </main>
  );
}
