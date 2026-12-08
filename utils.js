export const typeLabels = { rotative: 'Tontine rotative', objectif: 'Objectif collectif', epargne: 'Épargne collective', ponctuelle: 'Cotisation ponctuelle', permanente: 'Cotisation permanente' };
export const frequencyLabels = { daily: 'Quotidienne', weekly: 'Hebdomadaire', biweekly: 'Bimensuelle', monthly: 'Mensuelle', custom: 'Personnalisée' };
export const methodLabels = { mtn_mobile_money: 'MTN Mobile Money', orange_money: 'Orange Money', bank_transfer: 'Virement bancaire', cash: 'Espèces', bank_deposit: 'Dépôt bancaire' };
export const statusLabels = { pending: 'En attente', partial: 'Partiel', paid: 'Payé', late: 'En retard', disputed: 'Contesté', confirmed: 'Confirmé', rejected: 'Rejeté', active: 'Actif', scheduled: 'Programmée', completed: 'Effectuée', cancelled: 'Annulée', removed: 'Retiré' };
export const statusColors = {
  pending: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200', partial: 'bg-orange-50 text-orange-700 ring-1 ring-orange-200', paid: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200', confirmed: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200', completed: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200', active: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200', late: 'bg-red-50 text-red-700 ring-1 ring-red-200', disputed: 'bg-red-50 text-red-700 ring-1 ring-red-200', rejected: 'bg-red-50 text-red-700 ring-1 ring-red-200', scheduled: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200', cancelled: 'bg-slate-100 text-slate-600', removed: 'bg-slate-100 text-slate-600',
};
export function formatFCFA(value) { return `${new Intl.NumberFormat('fr-FR').format(Number(value || 0))} FCFA`; }
export function formatDate(value) { if (!value) return '—'; return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(value)); }
export function cn(...classes) { return classes.filter(Boolean).join(' '); }
export function normalizePhone(input) {
  const value = String(input || '').replace(/[\s.()-]/g, '');
  if (value.startsWith('+237')) return value;
  if (value.startsWith('237')) return `+${value}`;
  if (/^[2369]\d{8}$/.test(value)) return `+237${value}`;
  return value;
}
