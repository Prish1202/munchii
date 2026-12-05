import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Clock, Coins, Minus, Plus, ShoppingCart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MenuItem } from '@/hooks/useRestaurants';
import { productOptions, productPreparationMinutes, productPrice } from '@/lib/productDetails';
import { ProductImage } from './ProductImage';

export function ProductDetails({ item, grocery, outletName, backTo, disabled, onAdd }: {
  item: MenuItem; grocery: boolean; outletName: string; backTo: string; disabled: boolean;
  onAdd: (item: MenuItem, option?: { label: string; price: number }, quantity?: number) => void;
}) {
  const options = productOptions(item.quantity_options);
  const [optionLabel, setOptionLabel] = useState(options[0]?.label ?? '');
  const [quantity, setQuantity] = useState(1);
  const option = options.find(o => o.label === optionLabel) ?? options[0];
  const price = productPrice(option?.price ?? item.price, item.discount_percent);
  const prep = productPreparationMinutes(item);
  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-28">
      <Button asChild variant="ghost" className="-ml-3"><Link to={backTo}><ArrowLeft />Back to {grocery ? 'products' : 'menu'}</Link></Button>
      <ProductImage src={item.image_url} name={item.name} food={!grocery} className="aspect-[4/3] max-h-96 w-full" />
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">{outletName}</p>
        <h1 className="break-words text-2xl font-semibold">{item.name}</h1>
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-xl font-semibold text-primary">₹{price.toFixed(2)}</span>
          {!!item.discount_percent && <span className="text-sm text-muted-foreground line-through">₹{Number(option?.price ?? item.price).toFixed(2)}</span>}
          {option && <span className="text-sm text-muted-foreground">/ {option.label}</span>}
        </div>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground"><Clock className="h-4 w-4" />{prep > 0 ? `${prep} min ${grocery ? 'packing' : 'preparation'}` : 'Ready to pick'}</p>
      </div>
      {item.description && <section className="border-t pt-4"><h2 className="mb-2 text-base font-semibold">About this {grocery ? 'product' : 'item'}</h2><p className="whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground">{item.description}</p></section>}
      {options.length > 0 && <section className="border-t pt-4">
        <h2 className="mb-3 text-base font-semibold">{grocery ? 'Pack size / quantity' : 'Choose a variant'}</h2>
        <div className="grid grid-cols-2 gap-2">{options.map(o => <Button key={o.label} variant={option?.label === o.label ? 'default' : 'outline'} aria-pressed={option?.label === o.label} onClick={() => setOptionLabel(o.label)} className="h-auto min-h-12 whitespace-normal break-words py-3">{o.label} · ₹{productPrice(o.price, item.discount_percent).toFixed(2)}</Button>)}</div>
      </section>}
      <div className="flex items-center justify-between border-t pt-4">
        <h2 className="text-base font-semibold">Quantity</h2>
        <div className="flex items-center gap-3 rounded-lg border p-1">
          <Button size="icon" variant="ghost" aria-label="Decrease quantity" disabled={quantity <= 1} onClick={() => setQuantity(q => Math.max(1, q - 1))}><Minus /></Button>
          <span className="w-8 text-center tabular-nums">{quantity}</span>
          <Button size="icon" variant="ghost" aria-label="Increase quantity" onClick={() => setQuantity(q => q + 1)}><Plus /></Button>
        </div>
      </div>
      <p className="flex items-center gap-2 text-xs text-primary"><Coins className="h-4 w-4" />Earn 3% Coins on item total after pickup</p>
      <div className="fixed bottom-24 left-0 right-0 z-40 border-t bg-background/95 p-4 backdrop-blur md:bottom-0 md:left-64">
        <Button className="h-12 w-full" disabled={disabled || !item.available} onClick={() => onAdd(item, option, quantity)}><ShoppingCart />{disabled ? 'Outlet unavailable' : `Add to Cart · ₹${(price * quantity).toFixed(2)}`}</Button>
      </div>
    </div>
  );
}