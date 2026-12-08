import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

function cell(value) {
  let text = String(value ?? '');
  if (/^[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export async function GET(request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response('Non autorisé', { status: 401 });
  const { data: memberships } = await supabase.from('group_members').select('group_id,group:groups(id,name)').eq('user_id', user.id).eq('status', 'active');
  const ids = (memberships || []).map((m) => m.group_id);
  if (!ids.length) return new Response('Aucune transaction', { status: 200 });
  const requestedGroup = new URL(request.url).searchParams.get('group');
  const scope = requestedGroup && ids.includes(requestedGroup) ? [requestedGroup] : ids;
  const { data: transactions } = await supabase.from('transactions').select('*').in('group_id', scope).order('created_at', { ascending: false });
  const rows = [['Date', 'Tontine', 'Type', 'Montant FCFA', 'Référence', 'Description'], ...(transactions || []).map((t) => [t.created_at, memberships.find((m) => m.group_id === t.group_id)?.group.name || '', t.type === 'credit' ? 'Entrée' : 'Sortie', t.amount, t.reference, t.description])];
  const csv = rows.map((row) => row.map(cell).join(';')).join('\n');
  return new NextResponse(`\uFEFF${csv}`, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="historique-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
