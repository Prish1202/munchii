import { usesPrepTime } from './merchantTerms';

export function productPreparationMinutes(item: { fulfillment_type?: string | null; preparation_time_minutes?: number | null }) {
  if (!usesPrepTime(item.fulfillment_type)) return 0;
  return Math.max(0, item.preparation_time_minutes ?? 10);
}

export function productOptions(value: unknown): { label: string; price: number }[] {
  if (!Array.isArray(value)) return [];
  return value.filter((option): option is { label: string; price: number } =>
    !!option && typeof option.label === 'string' && option.label.trim().length > 0 &&
    Number.isFinite(Number(option.price)) && Number(option.price) >= 0,
  ).map(option => ({ label: option.label, price: Number(option.price) }));
}

export function productPrice(price: number, discount?: number | null) {
  return Number(price) * (1 - Math.min(100, Math.max(0, Number(discount) || 0)) / 100);
}