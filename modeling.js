function addDays(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}
function toISODate(date) {
  return date.toISOString().slice(0, 10);
}
function daysBetween(from, to) {
  const a = new Date(from).setHours(0, 0, 0, 0);
  const b = new Date(to).setHours(0, 0, 0, 0);
  return Math.round((b - a) / 864e5);
}
function formatFCFA(amount) {
  return new Intl.NumberFormat("fr-CM", {
    style: "decimal",
    maximumFractionDigits: 0
  }).format(amount) + " FCFA";
}
function formatDateFR(date) {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(date));
}
// Meme rendu, mais dans la langue de l'interface.
const LOCALE_TAGS = { fr: "fr-FR", en: "en-GB", pcm: "en-GB" };
function formatDateFor(date, locale = "fr") {
  return new Intl.DateTimeFormat(LOCALE_TAGS[locale] ?? "fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(new Date(date));
}
function buildSchedule(tontine, memberIds, existing = []) {
  if (memberIds.length === 0) return existing;
  const byNumber = new Map(existing.map((r) => [r.round_number, r]));
  const pot = tontine.amount_per_contribution * memberIds.length;
  const rounds = [];
  memberIds.forEach((memberId, index) => {
    const roundNumber = index + 1;
    const existingRound = byNumber.get(roundNumber);
    rounds.push({
      id: existingRound?.id ?? `${tontine.id}-r${roundNumber}`,
      tontine_id: tontine.id,
      round_number: roundNumber,
      beneficiary_member_id: existingRound?.beneficiary_member_id ?? memberId,
      due_date: existingRound?.due_date ?? toISODate(addDays(tontine.start_date, index * tontine.frequency_days)),
      payout_amount: existingRound?.payout_amount ?? pot,
      status: existingRound?.status ?? "scheduled"
    });
  });
  return rounds;
}
function projectCashflow(tontine, rounds, contributions) {
  let cumulative = 0;
  return [...rounds].sort((a, b) => a.round_number - b.round_number).map((round) => {
    const expected = tontine.amount_per_contribution;
    const collected = contributions.filter((c) => c.round_id === round.id && c.status === "paid").reduce((sum, c) => sum + Number(c.amount), 0);
    cumulative += collected;
    return {
      month: toISODate(new Date(round.due_date)).slice(0, 7),
      round: round.round_number,
      expected,
      collected,
      cumulative
    };
  });
}
function memberBalances(tontine, memberIds, memberNames, rounds, contributions, today = /* @__PURE__ */ new Date()) {
  const elapsedRounds = rounds.filter(
    (r) => r.status !== "cancelled" && daysBetween(r.due_date, today) >= 0
  );
  return memberIds.map((memberId) => {
    const due = elapsedRounds.length * tontine.amount_per_contribution;
    const paid = contributions.filter((c) => c.member_id === memberId && c.status === "paid").reduce((sum, c) => sum + Number(c.amount), 0);
    const late = contributions.filter(
      (c) => c.member_id === memberId && c.status === "late" && daysBetween(c.payment_date, today) > 0
    ).reduce((sum, c) => sum + Number(c.amount), 0);
    const standing = late > 0 ? "en_retard" : paid >= due ? "a_jour" : "en_retard";
    return {
      member_id: memberId,
      name: memberNames[memberId] ?? "Membre",
      paid,
      due,
      late,
      standing: paid > due && due > 0 ? "en_avance" : standing
    };
  });
}
function dueReminders(rounds, contributions, memberIds, memberEmails, daysBefore = 3, today = /* @__PURE__ */ new Date()) {
  const upcoming = rounds.filter((r) => {
    const left = daysBetween(today, r.due_date);
    return r.status !== "cancelled" && r.status !== "paid" && left >= 0 && left <= daysBefore;
  });
  return upcoming.flatMap(
    (round) => memberIds.filter(
      (memberId) => !contributions.some(
        (c) => c.round_id === round.id && c.member_id === memberId && c.status === "paid"
      )
    ).map((memberId) => ({
      member_id: memberId,
      email: memberEmails[memberId] ?? "",
      round,
      days_left: daysBetween(today, round.due_date)
    }))
  );
}
export {
  addDays,
  buildSchedule,
  daysBetween,
  dueReminders,
  formatDateFR,
  formatDateFor,
  formatFCFA,
  memberBalances,
  projectCashflow,
  toISODate
};
