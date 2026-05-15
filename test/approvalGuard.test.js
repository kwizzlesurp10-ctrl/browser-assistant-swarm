const { test } = require('node:test');
const assert = require('node:assert/strict');
const { actionRequiresApproval, partitionActions } = require('../lib/approvalGuard');

test('blocks checkout click selectors', () => {
  assert.equal(
    actionRequiresApproval({ type: 'click', selector: '#checkout-pay' }),
    true
  );
});

test('allows benign modify-dom', () => {
  assert.equal(
    actionRequiresApproval({ type: 'modify-dom', selector: 'textarea[name="q"]', text: 'duck' }),
    false
  );
});

test('partitionActions separates blocked', () => {
  const actions = [
    { type: 'modify-dom', selector: '#q', text: 'hi' },
    { type: 'click', selector: '#delete-account' },
  ];
  const { approved, blocked } = partitionActions(actions, { autoApprove: false });
  assert.equal(approved.length, 1);
  assert.equal(blocked.length, 1);
});
