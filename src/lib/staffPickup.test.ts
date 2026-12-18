/// <reference types="node" />
import { describe, test } from 'node:test';
import { equal } from 'node:assert';
import { canConfirmStaffPickup, normalizePickupOtp } from './staffPickup';

describe('staff pickup OTP', () => {
  test('accepts only a complete four-digit code for handover', () => {
    equal(canConfirmStaffPickup('1234'), true);
    equal(canConfirmStaffPickup('123'), false);
    equal(canConfirmStaffPickup('12345'), false);
    equal(canConfirmStaffPickup('12a4'), false);
  });

  test('removes non-numeric input and limits entry to four digits', () => {
    equal(normalizePickupOtp('1a2-3 456'), '1234');
  });
});
