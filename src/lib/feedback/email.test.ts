import assert from 'node:assert/strict';
import { test } from 'node:test';
import { feedbackEmail, feedbackMailto } from './email';

const now = new Date('2026-11-27T10:00:00Z');

test('the subject previews the first line; the body lists the details', () => {
  const { subject, text } = feedbackEmail(
    {
      message: '  The link sheet hid my last card.\nOn iPhone.  ',
      email: 'coach@example.com',
      context: { page: '/map', screen: '390x844', installed: true },
      userAgent: 'Safari',
    },
    now,
  );
  assert.equal(subject, 'StillTrue feedback: The link sheet hid my last card.');
  assert.match(text, /^The link sheet hid my last card\.\nOn iPhone\./);
  assert.match(text, /Reply to: coach@example\.com/);
  assert.match(text, /Installed app: yes/);
  assert.match(text, /Sent: 2026-11-27T10:00:00\.000Z/);
});

test('a long first line is cut, and missing details are left out', () => {
  const { subject, text } = feedbackEmail({ message: 'x'.repeat(80) }, now);
  assert.equal(subject.length, 'StillTrue feedback: '.length + 58);
  assert.ok(subject.endsWith('…'));
  assert.match(text, /Reply to: not given/);
  assert.doesNotMatch(text, /Page:|Screen:|Installed app:|Browser:/);
});

test('the fallback link keeps spaces as spaces', () => {
  assert.equal(
    feedbackMailto('Hi there'),
    'mailto:ovie@k3olabs.com?subject=StillTrue%20feedback&body=Hi%20there',
  );
});

test('a coach pilot sign-up leads with their email, and may have no message', () => {
  const { subject, text } = feedbackEmail({ kind: 'pilot', message: ' ', email: 'coach@example.com' }, now);
  assert.equal(subject, 'StillTrue coach pilot: coach@example.com');
  assert.match(text, /^\(no message\)/);
});
