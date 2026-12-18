export function normalizePickupOtp(value: string): string {
  return value.replace(/\D/g, '').slice(0, 4);
}

export function canConfirmStaffPickup(otp: string): boolean {
  return /^\d{4}$/.test(otp);
}
