import {
  buildSelectorCandidates,
  pickBestSelector,
} from '/lib/domSelector.mjs';

const MAX_DEPTH = 14;
const MAX_CHILDREN = 48;

/**
 * @typedef {{ id: string; tag: string; label: string; selector: string; attrs: Record<string, string>; children: TreeNode[] }} TreeNode
 */

/**
 * @param {Element} el
 * @param {number} depth
 * @returns {TreeNode | null}
 */
function walkElement(el, depth) {
  if (depth > MAX_DEPTH) return null;
  if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'SVG'].includes(el.tagName)) return null;

  const tag = el.tagName.toLowerCase();
  const attrs = {};
  for (const attr of el.attributes) {
    attrs[attr.name] = attr.value;
  }

  const id = el.id || `n-${crypto.randomUUID().slice(0, 8)}`;
  const label = formatNodeLabel(el);
  const candidates = buildSelectorCandidates({
    tagName: el.tagName,
    id: el.id || undefined,
    name: el.getAttribute('name') || undefined,
    className: el.className || undefined,
    type: el.getAttribute('type') || undefined,
    role: el.getAttribute('role') || undefined,
    href: el.getAttribute('href') || undefined,
  });

  const matchCounts = {};
  const doc = el.ownerDocument;
  for (const sel of candidates) {
    try {
      matchCounts[sel] = doc.querySelectorAll(sel).length;
    } catch {
      matchCounts[sel] = 0;
    }
  }
  const selector = pickBestSelector(candidates, matchCounts);

  /** @type {TreeNode} */
  const node = {
    id,
    tag,
    label,
    selector,
    attrs,
    children: [],
  };

  let count = 0;
  for (const child of el.children) {
    if (count >= MAX_CHILDREN) break;
    const childNode = walkElement(child, depth + 1);
    if (childNode) {
      node.children.push(childNode);
      count += 1;
    }
  }
  if (el.children.length > MAX_CHILDREN) {
    node.children.push({
      id: `${id}-more`,
      tag: '…',
      label: `… ${el.children.length - MAX_CHILDREN} more elements`,
      selector: '',
      attrs: {},
      children: [],
    });
  }

  return node;
}

/**
 * @param {Element} el
 */
function formatNodeLabel(el) {
  const tag = el.tagName.toLowerCase();
  const parts = [tag];
  if (el.id) parts.push(`#${el.id}`);
  const name = el.getAttribute('name');
  if (name) parts.push(`[name="${name}"]`);
  const type = el.getAttribute('type');
  if (type) parts.push(`[${type}]`);
  const text = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (text && ['a', 'button', 'label', 'h1', 'h2', 'h3', 'p', 'span'].includes(tag)) {
    parts.push(`"${text}"`);
  }
  return parts.join(' ');
}

/**
 * @param {string} html
 * @returns {TreeNode | null}
 */
export function parseHtmlToTree(html) {
  if (!html?.trim()) return null;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const root = doc.documentElement;
  if (!root) return null;
  return walkElement(root, 0);
}

/**
 * @param {HTMLElement} container
 * @param {{ html: string; filter?: string }} options
 */
export function mountDomNavigator(container, options) {
  const { html, filter = '' } = options;
  container.innerHTML = '';

  const tree = parseHtmlToTree(html);
  if (!tree) {
    container.innerHTML = '<p class="hint dom-nav-empty">No DOM to navigate. Run analyze first.</p>';
    return () => {};
  }

  const layout = document.createElement('div');
  layout.className = 'dom-nav-layout';

  const treePanel = document.createElement('div');
  treePanel.className = 'dom-tree-panel';
  const treeEl = document.createElement('div');
  treeEl.className = 'dom-tree';
  treeEl.setAttribute('role', 'tree');
  treePanel.appendChild(treeEl);

  const detailPanel = document.createElement('div');
  detailPanel.className = 'dom-detail-panel';
  detailPanel.innerHTML = '<p class="hint">Select a node to see attributes and a suggested selector.</p>';

  layout.append(treePanel, detailPanel);
  container.appendChild(layout);

  /** @type {TreeNode | null} */
  let selected = null;

  const filterLower = filter.trim().toLowerCase();

  /**
   * @param {TreeNode} node
   * @param {number} depth
   */
  function renderNode(node, depth) {
    if (filterLower && !nodeMatchesFilter(node, filterLower)) {
      const childMatch = node.children.some((c) => subtreeMatchesFilter(c, filterLower));
      if (!childMatch) return null;
    }

    const item = document.createElement('div');
    item.className = 'dom-tree-node';
    item.setAttribute('role', 'treeitem');
    item.setAttribute('aria-level', String(depth + 1));
    item.dataset.nodeId = node.id;

    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'dom-tree-row';
    if (selected?.id === node.id) row.classList.add('selected');

    const hasKids = node.children.length > 0 && node.tag !== '…';
    if (hasKids) {
      const toggle = document.createElement('span');
      toggle.className = 'dom-tree-toggle';
      toggle.textContent = '▾';
      row.appendChild(toggle);
    } else {
      const spacer = document.createElement('span');
      spacer.className = 'dom-tree-spacer';
      row.appendChild(spacer);
    }

    const label = document.createElement('span');
    label.className = 'dom-tree-label';
    label.textContent = node.label;
    row.appendChild(label);

    row.addEventListener('click', (e) => {
      e.stopPropagation();
      selected = node;
      treeEl.querySelectorAll('.dom-tree-row.selected').forEach((r) => {
        r.classList.remove('selected');
      });
      row.classList.add('selected');
      renderDetail(node);
      container.dispatchEvent(
        new CustomEvent('dom-nav-select', { detail: { node }, bubbles: true })
      );
    });

    item.appendChild(row);

    if (hasKids) {
      const kids = document.createElement('div');
      kids.className = 'dom-tree-children';
      kids.setAttribute('role', 'group');
      for (const child of node.children) {
        const childEl = renderNode(child, depth + 1);
        if (childEl) kids.appendChild(childEl);
      }
      item.appendChild(kids);
    }

    return item;
  }

  const rootEl = renderNode(tree, 0);
  if (rootEl) treeEl.appendChild(rootEl);

  /**
   * @param {TreeNode} node
   */
  function renderDetail(node) {
    detailPanel.innerHTML = '';
    const title = document.createElement('p');
    title.className = 'dom-detail-tag';
    title.textContent = `<${node.tag}>`;
    detailPanel.appendChild(title);

    const selRow = document.createElement('div');
    selRow.className = 'dom-detail-selector';
    const code = document.createElement('code');
    code.textContent = node.selector || '(no selector)';
    selRow.appendChild(code);
    if (node.selector) {
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn ghost sm';
      copyBtn.textContent = 'Copy selector';
      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(node.selector);
          copyBtn.textContent = 'Copied';
          setTimeout(() => {
            copyBtn.textContent = 'Copy selector';
          }, 1200);
        } catch {
          copyBtn.textContent = 'Copy failed';
        }
      });
      selRow.appendChild(copyBtn);
    }
    detailPanel.appendChild(selRow);

    const dl = document.createElement('dl');
    dl.className = 'dom-attr-list';
    const entries = Object.entries(node.attrs).slice(0, 24);
    if (!entries.length) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = 'No attributes';
      detailPanel.appendChild(empty);
    } else {
      for (const [key, value] of entries) {
        const dt = document.createElement('dt');
        dt.textContent = key;
        const dd = document.createElement('dd');
        dd.textContent = value.length > 120 ? `${value.slice(0, 120)}…` : value;
        dl.append(dt, dd);
      }
      detailPanel.appendChild(dl);
    }
  }

  return () => {
    container.innerHTML = '';
  };
}

/**
 * @param {TreeNode} node
 * @param {string} filter
 */
function nodeMatchesFilter(node, filter) {
  const hay = `${node.label} ${node.selector} ${JSON.stringify(node.attrs)}`.toLowerCase();
  return hay.includes(filter);
}

/**
 * @param {TreeNode} node
 * @param {string} filter
 */
function subtreeMatchesFilter(node, filter) {
  if (nodeMatchesFilter(node, filter)) return true;
  return node.children.some((c) => subtreeMatchesFilter(c, filter));
}
