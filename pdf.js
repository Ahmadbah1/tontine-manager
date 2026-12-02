/**
 * Générateur PDF minimal — aucune dépendance externe.
 * Produit un reçu A5 portrait, encodage WinAnsi (accents français).
 */

const A5 = { w: 420, h: 595 }

/** Remplace les caractères hors Latin-1 par leur équivalent ASCII. */
function toLatin1(value) {
  return String(value ?? '')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/[^\x00-\xFF]/g, '?')
}

/** Pied de page : nom public du service, sans adresse figée. */
function footerLine() {
  return process.env.APP_NAME ? `TontineManager CM — ${process.env.APP_NAME}` : 'TontineManager CM'
}

/** Échappe les caractères réservés d'une chaîne PDF. */
function escapePdf(value) {
  return toLatin1(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

/**
 * Construit une liste d'opérations de dessin.
 * Les coordonnées sont en points, origine en bas à gauche.
 */
function text(x, y, size, font, value) {
  return `BT /${font} ${size} Tf ${x} ${y} Td (${escapePdf(value)}) Tj ET`
}

function rect(x, y, w, h, gray) {
  return `${gray} g ${x} ${y} ${w} ${h} re f 0 g`
}

/**
 * @param {object} receipt
 * @param {string} receipt.receiptNumber
 * @param {string} receipt.memberName
 * @param {string} receipt.tontineName
 * @param {number} receipt.amount
 * @param {string} receipt.amountInWords
 * @param {string} receipt.paymentDate      date lisible
 * @param {string} receipt.method
 * @param {number} receipt.roundNumber
 * @param {string} [receipt.reference]
 * @param {string} [receipt.recordedBy]
 * @param {string} [receipt.issuedAt]
 * @returns {Buffer}
 */
export function buildReceiptPdf(receipt) {
  const { w, h } = A5
  const margin = 40
  const right = w - margin
  const ops = []

  // Bandeau supérieur : fond sombre, texte clair.
  ops.push(rect(0, h - 86, w, 86, 0.03))
  ops.push('1 g') // texte en blanc sur le bandeau
  ops.push(text(margin, h - 44, 17, 'F2', 'TontineManager CM'))
  ops.push(text(margin, h - 62, 9, 'F1', 'Gestion de tontines et de cotisations - Cameroun'))
  ops.push(text(right - 108, h - 44, 11, 'F2', 'RECU DE PAIEMENT'))
  ops.push('0 g') // retour au noir

  // Numéro de reçu
  let y = h - 120
  ops.push(text(margin, y, 9, 'F1', 'Recu numero'))
  ops.push(text(margin, y - 15, 13, 'F2', receipt.receiptNumber))
  ops.push(text(right - 120, y, 9, 'F1', 'Date du paiement'))
  ops.push(text(right - 120, y - 15, 11, 'F2', receipt.paymentDate))

  // Bloc montant
  y -= 62
  ops.push(rect(margin, y - 8, right - margin, 46, 0.95))
  ops.push(text(margin + 12, y + 22, 9, 'F1', 'MONTANT RECU'))
  ops.push(text(margin + 12, y + 2, 20, 'F2', `${formatNumber(receipt.amount)} FCFA`))
  ops.push(text(margin + 12, y - 12, 8, 'F1', receipt.amountInWords))

  // Détails
  const rows = [
    ['Membre', receipt.memberName],
    ['Tontine', receipt.tontineName],
    ['Tour', receipt.roundNumber ? `Tour ${receipt.roundNumber}` : '—'],
    ['Moyen de paiement', receipt.method],
    ['Reference', receipt.reference || '—'],
    ['Enregistre par', receipt.recordedBy || '—'],
  ]

  y -= 40
  for (const [label, value] of rows) {
    y -= 22
    ops.push(text(margin, y, 9, 'F1', label))
    ops.push(text(margin + 120, y, 9, 'F2', value))
    ops.push(`0.9 G ${margin} ${y - 6} m ${right} ${y - 6} l S 0 G`)
  }

  // Filigrane d'annulation : dessine AVANT le pied de page, et jamais l'inverse.
  if (receipt.cancelled) {
    ops.push('0.92 g')
    ops.push('BT /F2 46 Tf 0.8192 0.5736 -0.5736 0.8192 62 300 Tm (ANNULE) Tj ET')
    ops.push('0 g')
  }

  // Pied de page
  const footY = 78
  ops.push(`0.85 G ${margin} ${footY + 22} m ${right} ${footY + 22} l S 0 G`)
  ops.push(
    text(
      margin,
      footY + 6,
      8,
      'F1',
      'Ce recu atteste du versement ci-dessus. Conservez-le comme preuve de paiement.'
    )
  )
  ops.push(
    text(
      margin,
      footY - 6,
      8,
      'F1',
      `Emis le ${receipt.issuedAt}. Toute annulation est tracee dans le journal comptable.`
    )
  )
  ops.push(text(margin, footY - 20, 7, 'F1', footerLine()))

  const content = ops.join('\n')

  // Assemblage du fichier
  const objects = []
  objects.push('<< /Type /Catalog /Pages 2 0 R >>')
  objects.push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')
  objects.push(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] ` +
      '/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>'
  )
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
  objects.push(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  )
  objects.push(
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`
  )

  const chunks = []
  let offset = 0
  const push = (value) => {
    const buf = Buffer.from(value, 'latin1')
    chunks.push(buf)
    offset += buf.length
  }

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')

  const offsets = []
  objects.forEach((body, index) => {
    offsets.push(offset)
    push(`${index + 1} 0 obj\n${body}\nendobj\n`)
  })

  const xrefStart = offset
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const off of offsets) {
    xref += `${String(off).padStart(10, '0')} 00000 n \n`
  }
  push(xref)
  push(
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  )

  return Buffer.concat(chunks)
}

function formatNumber(amount) {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Number(amount))
}
