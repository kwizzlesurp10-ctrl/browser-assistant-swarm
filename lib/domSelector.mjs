/** @param {string} cls */
function escapeClass(cls) {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(cls);
  }
  return String(cls).replace(/([^\w-])/g, '\\$1');
}

/**
 * @param {string} value
 */
export function escapeAttr(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/**
 * @param {string} id
 */
export function selectorForId(id) {
  if (/^[a-zA-Z][\w-]*$/.test(id)) return `#${id}`;
  return `[id="${escapeAttr(id)}"]`;
}

/**
 * @param {{ tagName: string; id?: string; name?: string; className?: string; type?: string; role?: string; href?: string }} node
 * @returns {string[]}
 */
export function buildSelectorCandidates(node) {
  const tag = (node.tagName || '*').toLowerCase();
  const candidates = [];

  if (node.id) candidates.push(selectorForId(node.id));

  if (node.name) {
    candidates.push(`${tag}[name="${escapeAttr(node.name)}"]`);
    candidates.push(`[name="${escapeAttr(node.name)}"]`);
  }

  if (node.type && (tag === 'input' || tag === 'button')) {
    candidates.push(`${tag}[type="${escapeAttr(node.type)}"]`);
  }

  if (node.role) {
    candidates.push(`${tag}[role="${escapeAttr(node.role)}"]`);
  }

  const classes = (node.className || '')
    .split(/\s+/)
    .filter((c) => c && !/^(js|_|ng-)/.test(c))
    .slice(0, 2);
  for (const cls of classes) {
    candidates.push(`${tag}.${escapeClass(cls)}`);
  }

  candidates.push(tag);

  return [...new Set(candidates)];
}

/**
 * @param {string[]} candidates
 * @param {Record<string, number>} matchCounts
 */
export function pickBestSelector(candidates, matchCounts) {
  for (const sel of candidates) {
    const n = matchCounts[sel];
    if (n === 1) return sel;
  }
  for (const sel of candidates) {
    if (matchCounts[sel] > 0) return sel;
  }
  return candidates[0] || '';
}
