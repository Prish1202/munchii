/// <reference types="node" />
import { describe, test } from 'node:test';
import { deepStrictEqual, equal } from 'node:assert';
import { canOutletGoOnline, hasOutletPhoto, needsOutletPhoto, verificationChanges } from './outletReadiness';

describe('outlet photo readiness', () => {
  test('a verified outlet without a real photo is prompted and cannot go online', () => {
    const outlet = { verification_status: 'verified', is_active: false, photo_url: '  ' };
    equal(needsOutletPhoto(outlet), true);
    equal(canOutletGoOnline(outlet), false);
  });

  test('an uploaded outlet photo or logo allows a verified outlet to go online', () => {
    const outlet = { verification_status: 'verified', is_active: false, photo_url: 'https://example.com/outlet.webp' };
    equal(hasOutletPhoto(outlet), true);
    equal(needsOutletPhoto(outlet), false);
    equal(canOutletGoOnline(outlet), true);
  });

  test('unapproved outlets are not shown the post-approval photo prompt', () => {
    equal(needsOutletPhoto({ verification_status: 'pending', is_active: false, photo_url: null }), false);
    equal(canOutletGoOnline({ verification_status: 'pending', is_active: false, photo_url: 'photo.webp' }), false);
  });

  test('new approval always starts offline, including when a photo already exists', () => {
    deepStrictEqual(verificationChanges('verified'), { verification_status: 'verified', is_active: false });
    deepStrictEqual(verificationChanges('rejected'), { verification_status: 'rejected' });
  });
});
