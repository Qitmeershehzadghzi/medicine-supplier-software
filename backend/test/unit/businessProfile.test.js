import assert from 'node:assert/strict';
import test from 'node:test';
import { validateBusinessProfile } from '../../src/utils/businessProfile.js';

test('business print profile requires real contact and license fields', () => {
  const profile = { name: ' Supplier ', address: 'Main Road', phone: '03001234567', license: 'DL-123' };
  assert.equal(validateBusinessProfile(profile).name, 'Supplier');
  assert.throws(() => validateBusinessProfile({ ...profile, license: '' }), /business license/);
  assert.throws(() => validateBusinessProfile({ ...profile, logo: 'data:image/svg+xml;base64,AAAA' }), /PNG, JPEG or WebP/);
  assert.throws(() => validateBusinessProfile({ ...profile, logo: 'data:image/png;base64,AAAA' }), /do not match/);
  const logo = 'data:image/png;base64,iVBORw0KGgo=';
  assert.equal(validateBusinessProfile({ ...profile, logo }).logo, logo);
});
