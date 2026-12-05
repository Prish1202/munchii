import { ProductImage } from '@/components/customer/ProductImage';

export interface DisplayOrderItem {
  id: string;
  quantity: number;
  price_at_time: number;
  option_label?: string | null;
  menu_item?: { name: string; image_url?: string | null } | null;
}

export function OrderItemList({ items, showPrices = false }: { items?: DisplayOrderItem[]; showPrices?: boolean }) {
  return <div className="space-y-3">{items?.map(item => <div key={item.id} className="flex items-center gap-3">
    <ProductImage src={item.menu_item?.image_url} name={item.menu_item?.name || 'Item'} className="h-12 w-12" />
    <div className="min-w-0 flex-1">
      <p className="break-words text-sm font-medium">{item.quantity}× {item.menu_item?.name || 'Item no longer in catalogue'}</p>
      {item.option_label && <p className="break-words text-xs text-muted-foreground">{item.option_label}</p>}
    </div>
    {showPrices && <span className="shrink-0 text-sm font-medium">₹{(item.quantity * Number(item.price_at_time)).toFixed(2)}</span>}
  </div>)}</div>;
}