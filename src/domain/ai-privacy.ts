export function needsRedaction(text: string) {
  return /-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:ghp_|github_pat_|gsk_|sk-|AIza)[\w-]{20,}|\bAQ\.[\w.-]{36,}/u.test(text)
    || /\b[A-Z0-9.!#$%&'*+/=?^_{}~-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/iu.test(text)
    || /\b(?:SSN|social security(?: number)?|passport number|Aadhaar(?: number)?|patient (?:identifier|id))\s*[:#=]\s*[A-Z0-9-]{5,}\b/iu.test(text)
    || /\b(?:phone(?: number)?|mobile number|telephone)\s*[:=]\s*\+?\d(?:[\d(). -]*\d){7,}/iu.test(text)
}
