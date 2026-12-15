export interface OutletReadiness {
  verification_status?: string | null;
  is_active?: boolean | null;
  photo_url?: string | null;
}

export function hasOutletPhoto(outlet: Pick<OutletReadiness, 'photo_url'>): boolean {
  return !!outlet.photo_url?.trim();
}

export function needsOutletPhoto(outlet: OutletReadiness): boolean {
  return outlet.verification_status === 'verified' && !hasOutletPhoto(outlet);
}

export function canOutletGoOnline(outlet: OutletReadiness): boolean {
  return outlet.verification_status === 'verified' && hasOutletPhoto(outlet);
}

/** Newly approved outlets stay offline until the merchant adds a photo and goes online. */
export function verificationChanges(status: 'verified' | 'rejected') {
  return status === 'verified'
    ? { verification_status: status, is_active: false }
    : { verification_status: status };
}
