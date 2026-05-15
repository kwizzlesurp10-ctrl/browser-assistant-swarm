/**
 * @param {number} n
 * @param {number} fallback
 * @param {number} cap
 */
function envInt(n, fallback, cap) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return fallback;
  return Math.min(v, cap);
}

function assistDomMaxChars() {
  return envInt(process.env.ASSIST_DOM_MAX_CHARS, 120_000, 500_000);
}

function jsonBodyLimit() {
  const raw = process.env.JSON_BODY_LIMIT || '2mb';
  return raw;
}

/**
 * @param {{
 *   title?: string;
 *   url?: string;
 *   description?: string;
 *   headings?: { tag: string; text: string }[];
 *   links?: { text: string; href: string }[];
 *   interactables?: { role: string; text: string; selector: string }[];
 *   googleSearchField?: string;
 *   textSample?: string;
 * }} outline
 */
function formatPageOutline(outline) {
  if (!outline) return '';
  const lines = [
    'Page outline (for summarization):',
    `Title: ${outline.title || '(none)'}`,
    `URL: ${outline.url || '(none)'}`,
  ];
  if (outline.googleSearchField) {
    lines.push(`Google search box selector: ${outline.googleSearchField}`);
  }
  if (outline.description) lines.push(`Meta description: ${outline.description}`);
  if (outline.headings?.length) {
    lines.push('Headings:');
    for (const h of outline.headings.slice(0, 40)) {
      lines.push(`  ${h.tag}: ${h.text}`);
    }
  }
  if (outline.links?.length) {
    lines.push('Notable links:');
    for (const link of outline.links.slice(0, 25)) {
      lines.push(`  - ${link.text || '(no text)'} → ${link.href}`);
    }
  }
  if (outline.interactables?.length) {
    lines.push('Clickable targets (use these selectors for click/scroll):');
    for (const item of outline.interactables.slice(0, 50)) {
      lines.push(
        `  - ${item.role}: "${item.text || '(no label)'}" → ${item.selector}`
      );
    }
  }
  if (outline.textSample) {
    lines.push(`Visible text sample:\n${outline.textSample}`);
  }
  return lines.join('\n');
}

/**
 * @param {string} html
 * @param {number} [maxChars]
 */
function capAssistHtml(html, maxChars = assistDomMaxChars()) {
  const full = html || '';
  if (full.length <= maxChars) {
    return { html: full, domTruncated: false, domLength: full.length };
  }
  return {
    html: `${full.slice(0, maxChars)}\n<!-- assist DOM truncated; full page was ${full.length} chars -->`,
    domTruncated: true,
    domLength: full.length,
  };
}

module.exports = {
  assistDomMaxChars,
  jsonBodyLimit,
  formatPageOutline,
  capAssistHtml,
};
