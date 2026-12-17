// Thor's link protocol: only links that pass every rule are official.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkLink, looksLikeLink } from '../src/os/linkCheck.js';

const failed = (r) => r.failed.map((f) => f.id);

test('test_link_check_trusted_company_and_vendor_links_are_official', () => {
  for (const url of [
    'https://portal.dundermifflin.example/maintenance',
    'https://dundermifflin.example',
    'https://staplerco.example/catalogue',
    'vancepaper.example/catalogue',
  ]) {
    const r = checkLink(url);
    assert.equal(r.official, true, `${url}: ${failed(r)}`);
  }
});

test('test_link_check_phishing_mail_link_is_forbidden_by_lookalike_threat_and_sender', () => {
  const r = checkLink('https://portal.dundermifflin-helpdesk.example/verify', {
    flagged: ['dundermifflin-helpdesk.example'],
    known: { from: 'it-support@dundermifflin-helpdesk.example', spf: 'fail', dkim: 'fail' },
  });
  assert.equal(r.official, false);
  assert.deepEqual(failed(r), ['allowlist', 'threat', 'sender']);
  assert.match(r.failed[0].why, /Look-alike/);
});

test('test_link_check_each_link_trick_fails_its_own_rule', () => {
  const cases = {
    'http://portal.dundermifflin.example/maintenance': 'https',
    'https://dundermifflin.example@evil.example/login': 'userinfo',
    'https://203.0.113.9/login': 'ip',
    'https://xn--dundrmifflin-xyz.example/': 'lookalike-letters',
    'https://dundermifflin.example:8080/': 'port',
    'https://dundermifflin.example.evil.example/': 'allowlist',
    'https://click.officedepotly.example/r/8F3A': 'redirect',
    'https://dundermifflin.example/out?url=https://evil.example': 'redirect',
    'javascript:alert(1)': 'https',
  };
  for (const [url, rule] of Object.entries(cases)) {
    const r = checkLink(url);
    assert.equal(r.official, false, url);
    assert.ok(failed(r).includes(rule), `${url} should fail ${rule}, failed ${failed(r)}`);
  }
});

test('test_link_check_real_link_from_failed_sender_is_forbidden', () => {
  const r = checkLink('https://dundermifflin.example/', { known: { from: 'x@y.example', spf: 'fail', dkim: 'pass' } });
  assert.equal(r.official, false);
  assert.deepEqual(failed(r), ['sender']);
});

test('test_link_check_email_addresses_are_judged_by_domain', () => {
  assert.equal(checkLink('hr@dundermifflin.example').official, true);
  assert.equal(checkLink('talent@dundermifflin-careers.example').official, false);
});

test('test_link_check_address_bar_tells_links_from_searches', () => {
  for (const t of ['https://a.example', 'dundermifflin.example/x', 'hr@dundermifflin.example', 'javascript:alert(1)']) assert.ok(looksLikeLink(t), t);
  for (const t of ['Dunder Mifflin', 'Your internship, you are hired', '']) assert.ok(!looksLikeLink(t), t);
});
