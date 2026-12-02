/** Montant en toutes lettres, pour les reçus. */

const UNITS = [
  '',
  'un',
  'deux',
  'trois',
  'quatre',
  'cinq',
  'six',
  'sept',
  'huit',
  'neuf',
  'dix',
  'onze',
  'douze',
  'treize',
  'quatorze',
  'quinze',
  'seize',
  'dix-sept',
  'dix-huit',
  'dix-neuf',
]

const TENS = [
  '',
  '',
  'vingt',
  'trente',
  'quarante',
  'cinquante',
  'soixante',
  'soixante',
  'quatre-vingt',
  'quatre-vingt',
]

function below100(n) {
  if (n < 20) return UNITS[n]
  const ten = Math.floor(n / 10)
  const unit = n % 10

  if (ten === 7 || ten === 9) {
    const base = TENS[ten]
    return unit === 0 ? `${base}-dix` : `${base}-${UNITS[10 + unit]}`
  }

  if (unit === 0) return TENS[ten] + (ten === 8 ? 's' : '')
  if (unit === 1 && (ten === 2 || ten === 3 || ten === 4 || ten === 5 || ten === 6)) {
    return `${TENS[ten]}-et-un`
  }
  return `${TENS[ten]}-${UNITS[unit]}`
}

function below1000(n) {
  if (n < 100) return below100(n)
  const hundreds = Math.floor(n / 100)
  const rest = n % 100
  const prefix = hundreds === 1 ? 'cent' : `${UNITS[hundreds]} cent${rest === 0 ? 's' : ''}`
  return rest === 0 ? prefix : `${prefix} ${below100(rest)}`
}

function toWords(n) {
  if (n === 0) return 'zero'

  const parts = []

  const millions = Math.floor(n / 1_000_000)
  if (millions > 0) {
    parts.push(millions === 1 ? 'un million' : `${below1000(millions)} millions`)
  }

  const thousands = Math.floor((n % 1_000_000) / 1000)
  if (thousands > 0) {
    // « cent » et « vingt » perdent leur -s devant « mille » (cinq cent mille).
    const word = below1000(thousands).replace(/cents$/, 'cent').replace(/vingts$/, 'vingt')
    parts.push(thousands === 1 ? 'mille' : `${word} mille`)
  }

  const rest = n % 1000
  if (rest > 0) {
    parts.push(below1000(rest))
  }

  return parts.join(' ')
}

/** « cent vingt-cinq mille francs CFA » */
export function amountInWords(amount) {
  const value = Math.round(Number(amount) || 0)
  const words = toWords(value)
  return `${words} francs CFA`
}
