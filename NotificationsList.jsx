'use client';

import { useRouter } from 'next/navigation';
import { Bell, CheckCheck, Info, TriangleAlert, CircleCheck, CircleAlert } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { formatDate } from '@/lib/utils';
const icons = { info: Info, success: CircleCheck, warning: TriangleAlert, danger: CircleAlert };

export default function NotificationsList({ notifications = [] }) {
  const router = useRouter();
  async function markRead(id) { const supabase = createClient(); await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id); router.refresh(); }
  if (!notifications.length) return <div className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">Aucune notification pour le moment.</div>;
  return <div className="divide-y divide-slate-100">{notifications.map((item) => { const Icon = icons[item.type] || Bell; return <div key={item.id} className={`flex gap-3 py-3 ${item.read_at ? 'opacity-60' : ''}`}><span className="mt-0.5 text-sky-600"><Icon size={18} /></span><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-800">{item.title}</p><p className="mt-0.5 text-sm text-slate-500">{item.message}</p><p className="mt-1 text-xs text-slate-400">{formatDate(item.created_at)}</p></div>{!item.read_at && <button onClick={() => markRead(item.id)} className="self-start rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-600" title="Marquer comme lu"><CheckCheck size={17} /></button>}</div>; })}</div>;
}
