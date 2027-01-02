/// <reference types="node" />
import { describe, test } from 'node:test';
import { equal } from 'node:assert';
import {
  AppUpdateAvailability,
  FlexibleUpdateInstallStatus,
  type AppUpdateInfo,
} from '@capawesome/capacitor-app-update';
import { getAppUpdateAction } from './appUpdate';

function updateInfo(overrides: Partial<AppUpdateInfo>): AppUpdateInfo {
  return {
    updateAvailability: AppUpdateAvailability.UPDATE_AVAILABLE,
    immediateUpdateAllowed: false,
    flexibleUpdateAllowed: false,
    ...overrides,
  } as AppUpdateInfo;
}

describe('Play Store update flow', () => {
  test('does nothing when no update is available', () => {
    equal(getAppUpdateAction(updateInfo({
      updateAvailability: AppUpdateAvailability.UPDATE_NOT_AVAILABLE,
    })), 'none');
  });

  test('offers a restart when a flexible update has already downloaded', () => {
    equal(getAppUpdateAction(updateInfo({
      updateAvailability: AppUpdateAvailability.UPDATE_IN_PROGRESS,
      installStatus: FlexibleUpdateInstallStatus.DOWNLOADED,
    })), 'restart');
  });

  test('uses an immediate update when Play allows it', () => {
    equal(getAppUpdateAction(updateInfo({
      immediateUpdateAllowed: true,
      flexibleUpdateAllowed: true,
    })), 'immediate');
  });

  test('uses the immediate flow for critical-priority updates', () => {
    equal(getAppUpdateAction(updateInfo({ updatePriority: 4 })), 'immediate');
    equal(getAppUpdateAction(updateInfo({ updatePriority: 5 })), 'immediate');
  });

  test('starts a flexible update for ordinary updates when allowed', () => {
    equal(getAppUpdateAction(updateInfo({
      updatePriority: 3,
      flexibleUpdateAllowed: true,
    })), 'flexible');
  });

  test('does nothing when neither update flow is allowed', () => {
    equal(getAppUpdateAction(updateInfo({ updatePriority: 3 })), 'none');
  });
});
