import {
  AppUpdateAvailability,
  FlexibleUpdateInstallStatus,
  type AppUpdateInfo,
} from '@capawesome/capacitor-app-update';

export type AppUpdateAction = 'restart' | 'immediate' | 'flexible' | 'none';

// Google Play priorities run from 0 to 5; 4 and 5 are treated as critical.
export const CRITICAL_UPDATE_PRIORITY = 4;

export function getAppUpdateAction(info: AppUpdateInfo): AppUpdateAction {
  if (info.installStatus === FlexibleUpdateInstallStatus.DOWNLOADED) {
    return 'restart';
  }
  if (info.updateAvailability !== AppUpdateAvailability.UPDATE_AVAILABLE) {
    return 'none';
  }
  if (info.immediateUpdateAllowed || (info.updatePriority ?? 0) >= CRITICAL_UPDATE_PRIORITY) {
    return 'immediate';
  }
  if (info.flexibleUpdateAllowed) {
    return 'flexible';
  }
  return 'none';
}
