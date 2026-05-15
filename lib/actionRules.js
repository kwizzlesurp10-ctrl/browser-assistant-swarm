/** Shared Ollama guidance for browser action JSON. */
const BROWSER_ACTION_RULES = `
Rules (follow strictly):
- Use selectors that match the DOM snippet. Headings are element selectors: h1, h2, h3 — never .h1 or .h2 (those are invalid class names on example.com).
- For borders, colors, font-size, or layout: use ONLY {"type":"inject-css","value":"..."}. Do NOT click elements to "apply" CSS.
- {"type":"modify-dom"} changes visible text only, not CSS. Do not put CSS declarations in modify-dom text.
- Click only real controls present in the DOM (a, button, [role=button], input[type=submit]). Prefer selectors from the "Clickable targets" list when present.
- To reveal off-screen sections before clicking: {"type":"scroll","selector":"CSS_SELECTOR"} or {"type":"scroll","to":"bottom"} then click on the next step.
- Scroll actions: {"type":"scroll","selector":"#section"} scrolls element into view; {"type":"scroll","y":400} scrolls the window; {"type":"scroll","to":"top"|"bottom"}.
- For styling-only tasks: one inject-css action, then "done": true. No click step.
- Use at most 1–2 actions per step. Do not repeat inject-css with the same intent across steps.
- On google.com / www.google.com: the search box is textarea[name="q"] or #APjFqb — never [name="q"], input[name="q"], or label/text "Search query". Do NOT fill or submit search unless the user explicitly asked to search for something. To search: modify-dom on textarea[name="q"], then press Enter on textarea[name="q"]. Do NOT click btnK. No inject-css unless the user asked to style the page.
- After navigate or click that changes the page, set "done": false unless the user only asked to open a URL with no further interaction.
`;

const HEADING_CLASS_FIX = /^\.(h[1-6])$/i;

/**
 * @param {{ type: string; selector?: string; text?: string; value?: string; url?: string }} action
 * @returns {{ type: string; selector?: string; text?: string; value?: string; url?: string }}
 */
function normalizeAction(action) {
  if (!action || typeof action.type !== 'string') return action;
  const out = { ...action };
  if (typeof out.selector === 'string') {
    let trimmed = out.selector.trim();
    const headingFix = trimmed.match(HEADING_CLASS_FIX);
    if (headingFix) trimmed = headingFix[1].toLowerCase();
    if (/^\[name=["']q["']\]$/i.test(trimmed)) trimmed = 'textarea[name="q"]';
    out.selector = trimmed;
  }
  return out;
}

function actionTimeoutMs() {
  const n = Number(process.env.ACTION_TIMEOUT_MS);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 30000) : 5000;
}

module.exports = { BROWSER_ACTION_RULES, normalizeAction, actionTimeoutMs };
