import Link from 'next/link';
import { WalletCards } from 'lucide-react';

export default function Logo({ light = false }) {
  return (
    <Link href="/" className="inline-flex items-center gap-2.5">
      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-sky-600 text-white shadow-sm"><WalletCards size={22} strokeWidth={2.2} /></span>
      <span className={`text-lg font-extrabold tracking-tight ${light ? 'text-white' : 'text-slate-900'}`}>Tontine<span className="text-sky-600">Manager</span> <span className="text-xs font-bold text-slate-400">CM</span></span>
    </Link>
  );
}
