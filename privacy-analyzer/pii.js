// Finds personal data in text: fixed rules (regular expressions) + an AI model for names, places and organisations.

const luhn = s => { let sum = 0, alt = false; for (let i = s.length - 1; i >= 0; i--) { let d = +s[i]; if (alt) { d *= 2; if (d > 9) d -= 9; } sum += d; alt = !alt; } return sum % 10 === 0; };

export const RULES = [
  { kind: "personal-code", label: "Personal code", re: /\b\d{6}-\d{5}\b/g },
  { kind: "iban", label: "Bank account (IBAN)", re: /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,4})?\b/g },
  { kind: "card", label: "Payment card number", re: /\b(?:\d[ -]?){13,19}\b/g, check: m => { const d = m.replace(/\D/g, ""); return d.length >= 13 && d.length <= 19 && luhn(d); } },
  { kind: "email", label: "Email address", re: /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g },
  { kind: "phone", label: "Phone number", re: /(?:\+|\b00)\d{1,3}[\s-]?(?:\(?\d{1,4}\)?[\s-]?){2,4}\d{2,4}\b|\b\d{3}[\s-]\d{3}[\s-]\d{3,4}\b|\b2\d{7}\b/g,
    check: m => { const d = m.replace(/\D/g, ""); return d.length >= 8 && d.length <= 15; } },
  { kind: "birthdate", label: "Birth date", re: /\b(?:born|birthday|b\.|dob|date of birth|dzim(?:is|usi|šanas))\b[^.\n]{0,20}?\b(?:\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d{2}|(?:19|20)\d{2}-\d{2}-\d{2}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(?:19|20)\d{2})\b/gi },
  { kind: "address", label: "Home address", re: /\b\d{1,4}[a-z]?\s+(?:[A-ZĀČĒĢĪĶĻŅŠŪŽ][\wāčēģīķļņšūž-]+\s){1,3}(?:iela|street|st\.?|road|rd\.?|avenue|ave\.?|lane|prospekts|bulvāris)\b|\b[A-ZĀČĒĢĪĶĻŅŠŪŽ][\wāčēģīķļņšūž-]+\s(?:iela|street|road|avenue)\s\d{1,4}[a-z]?\b/g },
  { kind: "postcode", label: "Post code", re: /\bLV-?\d{4}\b/g },
];

export function findByRules(text) {
  const out = [];
  for (const r of RULES) {
    r.re.lastIndex = 0;
    for (const m of text.matchAll(r.re)) {
      if (r.check && !r.check(m[0])) continue;
      const s = m.index, e = s + m[0].length;
      if (out.some(o => s < o.end && e > o.start)) continue;   // earlier, more specific rules win
      out.push({ kind: r.kind, label: r.label, value: m[0].trim(), start: s, end: e, source: "rule" });
    }
  }
  return out;
}

// Joins BERT word pieces (B-PER, I-PER, "##") back into whole names / places / organisations
export function mergeEntities(tokens) {
  const ents = [];
  for (const t of tokens) {
    const [bio, type] = t.entity.split("-");
    const last = ents[ents.length - 1];
    const piece = t.word.startsWith("##");
    if (last && last.type === type && (bio === "I" || piece) && t.index <= last.lastIndex + 1) {
      last.word += piece ? t.word.slice(2) : " " + t.word; last.scores.push(t.score); last.lastIndex = t.index;
    } else if (!piece) {
      ents.push({ type, word: t.word, scores: [t.score], lastIndex: t.index });
    }
  }
  return ents.map(e => ({ type: e.type, word: e.word, score: e.scores.reduce((a, b) => a + b, 0) / e.scores.length }))
    .filter(e => e.score > 0.6 && e.word.length > 1);
}
export const NER_LABEL = { PER: "Person name", LOC: "Place", ORG: "School / workplace / organisation", MISC: "Other" };
