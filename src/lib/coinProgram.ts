export const COIN_COLOR_OPTIONS = [
  { value: 'coin', label: 'Munchii Gold' },
  { value: 'primary', label: 'Munchii Blue' },
  { value: 'accent', label: 'Teal' },
  { value: 'social', label: 'Royal Blue' },
  { value: 'delivery', label: 'Orange' },
] as const;

export const COIN_ICON_OPTIONS = [
  { value: 'coins', label: 'Coins' },
  { value: 'sparkles', label: 'Sparkles' },
  { value: 'star', label: 'Star' },
  { value: 'crown', label: 'Crown' },
  { value: 'leaf', label: 'Leaf' },
  { value: 'store', label: 'Outlet' },
] as const;

export function rewardRateFor(merchantType?: string | null) {
  return merchantType === 'grocery' ? 0.01 : 0.03;
}

export function redemptionValueFor(coins: number, issuingOutlet: boolean) {
  return coins * (issuingOutlet ? 1 : 0.5);
}
