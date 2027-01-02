/// <reference types="node" />
import { describe, test } from 'node:test';
import { equal } from 'node:assert';
import { getAuthLandingPath } from './authRouting';

describe('post-auth customer routing', () => {
  test('requires a username before opening the customer dashboard', () => {
    equal(getAuthLandingPath('customer', null), '/customer/setup-username');
    equal(getAuthLandingPath('customer', ''), '/customer/setup-username');
  });

  test('keeps existing customers and other roles on their normal destinations', () => {
    equal(getAuthLandingPath('customer', 'foodie'), '/customer');
    equal(getAuthLandingPath('restaurant', null), '/restaurant');
    equal(getAuthLandingPath('staff', null), '/staff');
  });
});
