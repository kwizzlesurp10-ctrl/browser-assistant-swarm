/**
 * Route side-panel tasks to vision-only vs DOM action loops.
 * @param {string} task
 * @returns {boolean}
 */
function taskHasDomActionIntent(task) {
  const t = String(task || '').trim();
  if (!t) return false;
  return /\b(click|scroll|press|navigate|go to|goto|fill|type|submit|select|expand|collapse|close|dismiss|tap|follow|visit|scroll to|scroll down|scroll up|find and click|press enter|hit enter|open the|open this|open a |open an )\b/i.test(
    t
  );
}

/**
 * Screenshot describe only — no DOM clicks/scrolls.
 * @param {string} task
 * @returns {boolean}
 */
function taskPrefersVisionOnly(task) {
  if (taskHasDomActionIntent(task)) return false;

  const t = String(task || '').trim();
  if (!t) return false;

  if (
    /\b(screenshot|screen\s*shot|what do you see|from the image|by image|visually)\b/i.test(
      t
    )
  ) {
    return true;
  }

  if (/\bdescribe\b/i.test(t)) {
    if (/\b(tab|page|screen|window|site|website|view)\b/i.test(t)) return true;
    if (/\b(current|open|this|visible|active)\b/i.test(t)) return true;
  }

  if (
    /\b(summarize|summary of|explain|tell me about|what is on|what's on)\b/i.test(
      t
    ) &&
    /\b(tab|page|screen|site|website|view)\b/i.test(t)
  ) {
    return true;
  }

  if (/\bwhat\s+(is|does)\s+(this|the)\s+(page|tab|site)\b/i.test(t)) {
    return true;
  }

  return false;
}

/** @deprecated use taskPrefersVisionOnly */
function taskPrefersVision(task) {
  return taskPrefersVisionOnly(task);
}

if (typeof window !== 'undefined') {
  window.taskPrefersVisionOnly = taskPrefersVisionOnly;
  window.taskHasDomActionIntent = taskHasDomActionIntent;
  window.taskPrefersVision = taskPrefersVision;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    taskPrefersVisionOnly,
    taskHasDomActionIntent,
    taskPrefersVision,
  };
}
