'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CalendarDays, Check, Copy, Download, Eye, Loader2, Plus, ShieldCheck, Shuffle, Wallet, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { cn, formatDate, formatFCFA, frequencyLabels, methodLabels, statusColors, statusLabels, typeLabels } from '@/lib/utils';

function PaymentModal({ contribution, group, user, onClose, onDone }) {
  const [supabase] = useState(() => createClient());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault(); setLoading(true); setError('');
    const form = new FormData(event.currentTarget);
    const file = form.get('proof');
    try {
      let proofPath = null;
      if (file && file.size > 0) {
        if (file.size > 5 * 1024 * 1024) throw new Error('La preuve ne doit pas dépasser 5 Mo.');
        proofPath = `${user.id}/${group.id}/${crypto.randomUUID()}-${file.name}`;
        const { error: uploadError } = await supabase.storage.from('payment-proofs').upload(proofPath, file);
        if (uploadError) throw uploadError;
      }
      const { error: rpcError } = await supabase.rpc('declare_payment', {
        p_contribution: contribution.id,
        p_amount: Number(form.get('amount')),
        p_method: form.get('method'),
        p_reference: String(form.get('reference') || '').trim() || null,
        p_proof_url: proofPath,
      });
      if (rpcError) throw rpcError;
      onDone();
    } catch (err) { setError(err.message || 'Déclaration impossible.'); setLoading(false); }
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-5 flex items-start justify-between"><div><h3 className="text-xl font-bold">Déclarer un paiement</h3><p className="mt-1 text-sm text-slate-500">Échéance du {formatDate(contribution.due_date)} · reste {formatFCFA(Math.max(0, contribution.expected_amount - contribution.paid_amount))}</p></div><button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X size={20} /></button></div>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2"><label><span className="label">Montant (FCFA)</span><input className="input" name="amount" type="number" min={1} max={Math.max(1, contribution.expected_amount - contribution.paid_amount)} defaultValue={Math.max(1, contribution.expected_amount - contribution.paid_amount)} required /></label><label><span className="label">Moyen de paiement</span><select className="input" name="method" required>{Object.entries(methodLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>
          <label><span className="label">Référence de transaction</span><input className="input" name="reference" placeholder="Ex. PP20261207-XXXX" /></label>
          <label><span className="label">Preuve <span className="font-normal text-slate-400">(capture ou PDF, facultative)</span></span><input className="input" name="proof" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" /></label>
          <div className="rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">La déclaration ne vaut pas validation. L’administrateur ou le trésorier confirmera le paiement après vérification.</div>
          {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
          <button className="btn w-full" disabled={loading}>{loading && <Loader2 className="animate-spin" size={18} />}Envoyer pour validation</button>
        </form>
      </div>
    </div>
  );
}

export default function GroupManager({ group, currentUser, membership, members, contributions, payments, distributions, transactions }) {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [tab, setTab] = useState('apercu');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [paymentContribution, setPaymentContribution] = useState(null);
  const [inviteToken, setInviteToken] = useState('');
  const isFinance = ['admin', 'treasurer'].includes(membership?.role);
  const isAdmin = membership?.role === 'admin';
  const activeMembers = useMemo(() => members.filter((m) => m.status === 'active'), [members]);
  const collected = transactions.filter((t) => t.type === 'credit').reduce((sum, t) => sum + Number(t.amount), 0);
  const distributed = transactions.filter((t) => t.type === 'debit').reduce((sum, t) => sum + Number(t.amount), 0);
  const balance = collected - distributed;
  const nextBeneficiary = [...activeMembers].filter((m) => m.position).sort((a, b) => a.position - b.position)[0];
  const tabs = [['apercu', 'Aperçu'], ['cotisations', 'Cotisations'], ['calendrier', 'Calendrier'], ['membres', 'Membres'], ['finances', 'Finances']];

  function memberName(memberId) { const member = members.find((m) => m.id === memberId); return member?.profile ? `${member.profile.first_name} ${member.profile.last_name}` : 'Membre'; }
  async function run(key, action) { setBusy(key); setError(''); setNotice(''); try { await action(); router.refresh(); } catch (err) { setError(err.message || 'L’opération a échoué.'); } finally { setBusy(''); } }
  async function copyCode() { await navigator.clipboard.writeText(group.invite_code); setNotice('Code d’invitation copié.'); }
  async function openProof(path) { const { data, error: signedError } = await supabase.storage.from('payment-proofs').createSignedUrl(path, 60); if (signedError) { setError(signedError.message); return; } window.open(data.signedUrl, '_blank', 'noopener,noreferrer'); }

  const events = [
    ...contributions.map((c) => ({ id: `c-${c.id}`, date: c.due_date, type: 'Cotisation', title: memberName(c.member_id), amount: c.expected_amount, status: c.status })),
    ...distributions.map((d) => ({ id: `d-${d.id}`, date: d.scheduled_date, type: 'Distribution', title: memberName(d.beneficiary_id), amount: d.amount, status: d.status })),
  ].sort((a, b) => String(a.date).localeCompare(String(b.date)));

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white"><div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6"><Link href="/tableau-de-bord" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-sky-700"><ArrowLeft size={18} />Tableau de bord</Link><span className="badge bg-sky-50 text-sky-700">{typeLabels[group.type]}</span></div></header>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <section className="card mb-6">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
            <div><p className="text-xs font-bold uppercase tracking-[.18em] text-sky-600">Espace tontine</p><h1 className="mt-1 text-2xl font-black sm:text-3xl">{group.name}</h1><p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-500">{group.description || 'Aucune description renseignée.'}</p><div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-500"><span className="badge bg-slate-100">{frequencyLabels[group.frequency]}</span><span className="badge bg-slate-100">{formatFCFA(group.contribution_amount)} / échéance</span><span className="badge bg-slate-100">{activeMembers.length}/{group.max_members} membres</span></div></div>
            {isAdmin && <button onClick={copyCode} className="btn-secondary"><Copy size={16} />Code : <span className="font-mono font-bold">{group.invite_code}</span></button>}
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl bg-emerald-50 p-4"><p className="text-xs font-semibold text-emerald-700">Collecté</p><p className="mt-1 text-lg font-black text-emerald-900">{formatFCFA(collected)}</p></div>
            <div className="rounded-2xl bg-sky-50 p-4"><p className="text-xs font-semibold text-sky-700">Distribué</p><p className="mt-1 text-lg font-black text-sky-900">{formatFCFA(distributed)}</p></div>
            <div className="rounded-2xl bg-amber-50 p-4"><p className="text-xs font-semibold text-amber-700">Solde disponible</p><p className="mt-1 text-lg font-black text-amber-900">{formatFCFA(balance)}</p></div>
            <div className="rounded-2xl bg-slate-100 p-4"><p className="text-xs font-semibold text-slate-600">Prochain bénéficiaire</p><p className="mt-1 truncate text-sm font-bold text-slate-900">{nextBeneficiary?.profile ? `${nextBeneficiary.profile.first_name} ${nextBeneficiary.profile.last_name}` : 'À définir'}</p></div>
          </div>
        </section>
        {error && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>}
        {notice && <div className="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">{notice}</div>}
        <nav className="mb-5 flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1">{tabs.map(([value, label]) => <button key={value} onClick={() => setTab(value)} className={cn('whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition', tab === value ? 'bg-sky-600 text-white' : 'text-slate-500 hover:bg-slate-100')}>{label}</button>)}</nav>

        {tab === 'apercu' && (
          <div className="grid gap-6 lg:grid-cols-[1.4fr_.6fr]">
            <div className="space-y-6">
              <section className="card"><h2 className="text-lg font-bold">Prochaines échéances</h2>{contributions.filter((c) => c.status !== 'paid').slice(0, 6).map((c) => <div key={c.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0"><div><p className="text-sm font-semibold">{memberName(c.member_id)}</p><p className="text-xs text-slate-400">{formatDate(c.due_date)}</p></div><div className="text-right"><p className="text-sm font-bold">{formatFCFA(c.expected_amount - c.paid_amount)}</p><span className={cn('badge', statusColors[c.status])}>{statusLabels[c.status]}</span></div></div>)}{!contributions.some((c) => c.status !== 'paid') && <p className="py-5 text-sm text-slate-500">Aucune échéance en attente.</p>}</section>
              <section className="card"><h2 className="text-lg font-bold">Règlement intérieur</h2><p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-600">{group.rules || 'Le règlement n’a pas encore été renseigné.'}</p>{group.join_conditions && <div className="mt-4 rounded-xl bg-slate-50 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-400">Conditions d’adhésion</p><p className="mt-1 text-sm text-slate-600">{group.join_conditions}</p></div>}</section>
            </div>
            <div className="space-y-6">
              <section className="card"><h2 className="flex items-center gap-2 text-lg font-bold"><ShieldCheck size={20} className="text-emerald-600" />Transparence</h2><p className="mt-2 text-sm leading-relaxed text-slate-500">Chaque paiement confirmé génère une transaction et une trace d’audit. Aucun fonds n’est conservé par la plateforme.</p><Link href={`/api/history?group=${group.id}`} className="btn-secondary mt-4 w-full"><Download size={16} />Exporter l’historique</Link></section>
              {isFinance && <section className="card"><h2 className="text-lg font-bold">Paiements à valider</h2><p className="mt-1 text-sm text-slate-500">{payments.filter((p) => p.status === 'pending').length} déclaration(s) en attente.</p><button onClick={() => setTab('cotisations')} className="btn mt-4 w-full">Voir les cotisations</button></section>}
            </div>
          </div>
        )}

        {tab === 'cotisations' && (
          <div className="space-y-6">
            {isFinance && <section className="card"><div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="text-lg font-bold">Générer une échéance</h2><p className="text-sm text-slate-500">Crée les cotisations attendues pour tous les membres actifs.</p></div><form onSubmit={(e) => { e.preventDefault(); const date = new FormData(e.currentTarget).get('due_date'); run('generate', async () => { const { error: rpcError } = await supabase.rpc('generate_contributions', { p_group: group.id, p_due_date: date }); if (rpcError) throw rpcError; setNotice('Échéance générée.'); }); }} className="flex gap-2"><input className="input" type="date" name="due_date" defaultValue={new Date().toISOString().slice(0, 10)} required /><button className="btn" disabled={busy === 'generate'}>{busy === 'generate' ? <Loader2 className="animate-spin" size={16} /> : <Plus size={16} />}Générer</button></form></div></section>}
            <section className="table-wrap"><table className="min-w-full"><thead className="bg-slate-50"><tr><th className="th">Membre</th><th className="th">Échéance</th><th className="th">Attendu</th><th className="th">Versé</th><th className="th">Statut</th><th className="th">Action</th></tr></thead><tbody className="divide-y divide-slate-100">{[...contributions].sort((a, b) => String(b.due_date).localeCompare(String(a.due_date))).map((c) => <tr key={c.id}><td className="td font-semibold">{memberName(c.member_id)}</td><td className="td">{formatDate(c.due_date)}</td><td className="td">{formatFCFA(c.expected_amount)}</td><td className="td font-semibold text-emerald-700">{formatFCFA(c.paid_amount)}</td><td className="td"><span className={cn('badge', statusColors[c.status])}>{statusLabels[c.status]}</span></td><td className="td">{c.member_id === membership.id && c.status !== 'paid' && <button onClick={() => setPaymentContribution(c)} className="btn-secondary !px-3 !py-1.5">Déclarer</button>}</td></tr>)}</tbody></table>{!contributions.length && <p className="p-6 text-center text-sm text-slate-500">Aucune cotisation. L’administrateur peut générer la première échéance.</p>}</section>
            {isFinance && <section className="card"><h2 className="text-lg font-bold">Déclarations de paiement</h2><div className="mt-3 space-y-3">{payments.map((p) => <div key={p.id} className="rounded-2xl border border-slate-200 p-4"><div className="flex flex-col justify-between gap-3 md:flex-row md:items-center"><div><p className="font-semibold">{memberName(p.member_id)} · {formatFCFA(p.amount)}</p><p className="text-xs text-slate-500">{methodLabels[p.method]} · {formatDate(p.created_at)} {p.reference ? `· ${p.reference}` : ''}</p>{p.review_note && <p className="mt-1 text-xs text-slate-500">Note : {p.review_note}</p>}</div><div className="flex flex-wrap items-center gap-2"><span className={cn('badge', statusColors[p.status])}>{statusLabels[p.status]}</span>{p.proof_url && <button onClick={() => openProof(p.proof_url)} className="btn-secondary !px-3 !py-1.5"><Eye size={15} />Preuve</button>}{p.status === 'pending' && isFinance && <><button className="btn-success" disabled={busy === `ok-${p.id}`} onClick={() => run(`ok-${p.id}`, async () => { const { error: rpcError } = await supabase.rpc('review_payment', { p_payment: p.id, p_confirm: true, p_note: 'Paiement vérifié' }); if (rpcError) throw rpcError; setNotice('Paiement validé.'); })}>{busy === `ok-${p.id}` ? <Loader2 className="animate-spin" size={15} /> : <Check size={15} />}Valider</button><button className="btn-danger" disabled={busy === `no-${p.id}`} onClick={() => run(`no-${p.id}`, async () => { const note = window.prompt('Motif du rejet :', 'Preuve incorrecte ou montant non reçu'); if (note === null) return; const { error: rpcError } = await supabase.rpc('review_payment', { p_payment: p.id, p_confirm: false, p_note: note }); if (rpcError) throw rpcError; setNotice('Paiement rejeté.'); })}><X size={15} />Rejeter</button></>}</div></div></div>)}{!payments.length && <p className="py-5 text-sm text-slate-500">Aucune déclaration de paiement.</p>}</div></section>}
          </div>
        )}

        {tab === 'calendrier' && (
          <section className="card"><h2 className="mb-4 flex items-center gap-2 text-lg font-bold"><CalendarDays size={20} className="text-sky-600" />Calendrier de la tontine</h2><div className="space-y-3">{events.map((event) => <div key={event.id} className="flex flex-col gap-2 rounded-2xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-3"><span className={cn('grid h-10 w-10 place-items-center rounded-xl', event.type === 'Distribution' ? 'bg-sky-50 text-sky-600' : 'bg-emerald-50 text-emerald-600')}>{event.type === 'Distribution' ? <Wallet size={18} /> : <CalendarDays size={18} />}</span><div><p className="text-sm font-bold">{event.type} · {event.title}</p><p className="text-xs text-slate-500">{formatDate(event.date)}</p></div></div><div className="text-left sm:text-right"><p className="font-bold">{formatFCFA(event.amount)}</p><span className={cn('badge', statusColors[event.status])}>{statusLabels[event.status]}</span></div></div>)}{!events.length && <p className="py-6 text-center text-sm text-slate-500">Le calendrier est vide.</p>}</div></section>
        )}

        {tab === 'membres' && (
          <div className="space-y-6">
            {isAdmin && <section className="card flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="text-lg font-bold">Ordre de passage</h2><p className="text-sm text-slate-500">Tirage au sort parmi les membres actifs, journalisé et notifié.</p></div><button className="btn" disabled={busy === 'shuffle'} onClick={() => { if (!window.confirm('Tirer au sort un nouvel ordre de passage ?')) return; run('shuffle', async () => { const { error: rpcError } = await supabase.rpc('shuffle_rotation', { p_group: group.id }); if (rpcError) throw rpcError; setNotice('Ordre de passage mis à jour.'); }); }}>{busy === 'shuffle' ? <Loader2 className="animate-spin" size={16} /> : <Shuffle size={16} />}Tirer au sort</button></section>}
            <section className="table-wrap"><table className="min-w-full"><thead className="bg-slate-50"><tr><th className="th">Membre</th><th className="th">Téléphone</th><th className="th">Rôle</th><th className="th">Statut</th><th className="th">Passage</th>{isAdmin && <th className="th">Actions</th>}</tr></thead><tbody className="divide-y divide-slate-100">{members.map((m) => <tr key={m.id}><td className="td font-semibold">{m.profile?.first_name} {m.profile?.last_name}</td><td className="td">{m.profile?.phone || '—'}</td><td className="td">{m.role === 'admin' ? 'Administrateur' : m.role === 'treasurer' ? 'Trésorier' : 'Membre'}</td><td className="td"><span className={cn('badge', statusColors[m.status] || 'bg-slate-100 text-slate-600')}>{statusLabels[m.status] || m.status}</span></td><td className="td">{m.position ? `#${m.position}` : '—'}</td>{isAdmin && <td className="td"><div className="flex gap-2"><select className="input !w-auto !py-1.5" value={m.role} disabled={m.user_id === currentUser.id || busy === `role-${m.id}`} onChange={(e) => run(`role-${m.id}`, async () => { const { error: rpcError } = await supabase.rpc('update_member', { p_member: m.id, p_role: e.target.value, p_status: null }); if (rpcError) throw rpcError; })}><option value="member">Membre</option><option value="treasurer">Trésorier</option><option value="admin">Admin</option></select><select className="input !w-auto !py-1.5" value={m.status} disabled={m.user_id === currentUser.id || busy === `status-${m.id}`} onChange={(e) => run(`status-${m.id}`, async () => { const { error: rpcError } = await supabase.rpc('update_member', { p_member: m.id, p_role: null, p_status: e.target.value }); if (rpcError) throw rpcError; })}><option value="pending">En attente</option><option value="active">Actif</option><option value="rejected">Rejeté</option><option value="removed">Retiré</option></select></div></td>}</tr>)}</tbody></table></section>
            {isAdmin && <section className="card"><h2 className="text-lg font-bold">Créer une invitation</h2><form onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); run('invite', async () => { const { data, error: rpcError } = await supabase.rpc('create_invitation', { p_group: group.id, p_phone: String(form.get('phone') || '') || null, p_email: String(form.get('email') || '') || null }); if (rpcError) throw rpcError; setInviteToken(data); setNotice('Invitation créée.'); }); }} className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto]"><input className="input" name="phone" placeholder="Téléphone (facultatif)" /><input className="input" name="email" type="email" placeholder="E-mail (facultatif)" /><button className="btn" disabled={busy === 'invite'}>{busy === 'invite' ? <Loader2 className="animate-spin" size={16} /> : <Plus size={16} />}Créer</button></form>{inviteToken && <div className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Jeton d’invitation : <span className="font-mono font-bold">{inviteToken}</span></div>}</section>}
          </div>
        )}

        {tab === 'finances' && (
          <div className="space-y-6">
            {isFinance && <section className="card"><h2 className="text-lg font-bold">Programmer une distribution</h2><form onSubmit={(e) => { e.preventDefault(); const form = new FormData(e.currentTarget); run('distribution', async () => { const { error: rpcError } = await supabase.rpc('create_distribution', { p_group: group.id, p_beneficiary: form.get('beneficiary'), p_amount: Number(form.get('amount')), p_date: form.get('date'), p_notes: String(form.get('notes') || '') }); if (rpcError) throw rpcError; setNotice('Distribution programmée.'); }); }} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_auto]"><select className="input" name="beneficiary" required><option value="">Choisir un bénéficiaire</option>{activeMembers.map((m) => <option key={m.id} value={m.id}>{m.profile?.first_name} {m.profile?.last_name}</option>)}</select><input className="input" name="amount" type="number" min={1} defaultValue={group.contribution_amount * Math.max(1, activeMembers.length)} required /><input className="input" name="date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} required /><button className="btn" disabled={busy === 'distribution'}>{busy === 'distribution' ? <Loader2 className="animate-spin" size={16} /> : <Plus size={16} />}Programmer</button><input className="input sm:col-span-2 lg:col-span-4" name="notes" placeholder="Note (facultative)" /></form></section>}
            <section className="card"><div className="flex items-center justify-between"><h2 className="text-lg font-bold">Distributions</h2><Link href={`/api/history?group=${group.id}`} className="btn-secondary"><Download size={16} />CSV</Link></div><div className="mt-3 space-y-3">{distributions.map((d) => <div key={d.id} className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 p-3 sm:flex-row sm:items-center"><div><p className="text-sm font-semibold">{memberName(d.beneficiary_id)} · {formatFCFA(d.amount)}</p><p className="text-xs text-slate-500">{formatDate(d.scheduled_date)} {d.reference ? `· ${d.reference}` : ''}</p></div><div className="flex items-center gap-2"><span className={cn('badge', statusColors[d.status])}>{statusLabels[d.status]}</span>{d.status === 'scheduled' && isFinance && <button className="btn-success" disabled={busy === `done-${d.id}`} onClick={() => run(`done-${d.id}`, async () => { const { error: rpcError } = await supabase.rpc('complete_distribution', { p_distribution: d.id }); if (rpcError) throw rpcError; setNotice('Distribution effectuée.'); })}><Check size={15} />Effectuer</button>}</div></div>)}{!distributions.length && <p className="py-4 text-sm text-slate-500">Aucune distribution.</p>}</div></section>
            <section className="table-wrap"><table className="min-w-full"><thead className="bg-slate-50"><tr><th className="th">Date</th><th className="th">Type</th><th className="th">Description</th><th className="th">Montant</th><th className="th">Référence</th></tr></thead><tbody className="divide-y divide-slate-100">{transactions.map((t) => <tr key={t.id}><td className="td">{formatDate(t.created_at)}</td><td className="td"><span className={cn('badge', t.type === 'credit' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700')}>{t.type === 'credit' ? 'Entrée' : 'Sortie'}</span></td><td className="td">{t.description}</td><td className={cn('td font-bold', t.type === 'credit' ? 'text-emerald-700' : 'text-red-700')}>{t.type === 'credit' ? '+' : '−'}{formatFCFA(t.amount)}</td><td className="td font-mono text-xs">{t.reference}</td></tr>)}</tbody></table>{!transactions.length && <p className="p-6 text-center text-sm text-slate-500">Aucune transaction financière.</p>}</section>
          </div>
        )}
      </div>
      {paymentContribution && <PaymentModal contribution={paymentContribution} group={group} user={currentUser} onClose={() => setPaymentContribution(null)} onDone={() => { setPaymentContribution(null); setNotice('Paiement déclaré, en attente de validation.'); router.refresh(); }} />}
    </main>
  );
}
