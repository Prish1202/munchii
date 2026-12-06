import { outletClosedLabel } from '@/lib/outletHours';
import { useState, useMemo, useEffect } from 'react';
import { applySeo, SITE_URL } from '@/components/seo/Seo';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { useRestaurant, useMenuItems, useMenuCategories } from '@/hooks/useRestaurants';
import { lineKeyOf, useCart } from '@/contexts/CartContext';
import { isGrocery } from '@/lib/merchantTerms';
import { useRestaurantRating } from '@/hooks/useReviews';
import { useMenuCatalogueRealtime } from '@/hooks/useMenuCatalogueRealtime';
import { useSmartSearch } from '@/hooks/useSmartSearch';
import { OutletInfoDialog } from '@/components/customer/OutletInfoDialog';
import { ArrowLeft, Info, MapPin, Plus, Minus, ShoppingCart, Star, Clock, Percent, SlidersHorizontal, ArrowUpDown } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuTrigger,
  DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';

import { ProductImage } from '@/components/customer/ProductImage';
import { ProductDetails } from '@/components/customer/ProductDetails';
import { productOptions, productPreparationMinutes, productPrice } from '@/lib/productDetails';

type SortOption = 'default' | 'price_low' | 'price_high' | 'name_asc' | 'discount';

export default function RestaurantMenu() {
  const { id = '' } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const productId = params.get('product');
  useEffect(() => {
    if (productId) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [productId]);
  useMenuCatalogueRealtime(id);
  const { data: restaurant, isLoading: loadingRestaurant } = useRestaurant(id);
  const { data: ratingData } = useRestaurantRating(id);
  const { data: menuItems, isLoading: loadingMenu } = useMenuItems(id);
  const { data: categories } = useMenuCategories(id);
  const [infoOpen, setInfoOpen] = useState(false);

  useEffect(() => {
    if (!restaurant) return;
    const path = `/customer/restaurant/${id}`;
    const items = (menuItems ?? []) as any[];
    applySeo({
      title: `${restaurant.name} — Menu & Pre-order | Munchii`,
      description: `Pre-order from ${restaurant.name}${restaurant.address ? ` in ${restaurant.address}` : ''}. Browse ${items.length || 'the'} menu items, pick a pickup window and earn 3% Coins.`.slice(0, 160),
      path,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Restaurant',
        name: restaurant.name,
        url: `${SITE_URL}${path}`,
        ...(restaurant.address ? { address: restaurant.address } : {}),
        ...(ratingData && ratingData.reviewCount > 0
          ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: ratingData.avgRating, reviewCount: ratingData.reviewCount } }
          : {}),
        hasMenu: {
          '@type': 'Menu',
          hasMenuItem: items.slice(0, 50).map((m) => ({
            '@type': 'MenuItem',
            name: m.name,
            ...(m.description ? { description: m.description } : {}),
            offers: { '@type': 'Offer', price: m.price, priceCurrency: 'INR' },
          })),
        },
      },
    });
  }, [restaurant, menuItems, ratingData, id]);
  const { items: cartItems, addItem, updateQuantity, totalItems, totalAmount, restaurantId } = useCart();
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const grocery = isGrocery((restaurant as any)?.merchant_type);
  const smart = useSmartSearch(id, search);
  const searching = !!search.trim();

  useEffect(() => {
    setActiveCategory('all');
    setSearch('');
  }, [id]);

  const getCartQuantity = (menuItemId: string, optionLabel?: string | null) => {
    const item = cartItems.find(i => lineKeyOf(i) === lineKeyOf({ menuItemId, optionLabel }));
    return item?.quantity || 0;
  };

  const handleAddItem = (item: any, opt?: { label: string; price: number }, quantity = 1) => {
    if (outletClosedLabel(restaurant as any)) { toast.error('This outlet is offline right now.'); return; }
    const discount = (item as any).discount_percent || 0;
    const basePrice = opt ? Number(opt.price) : item.price;
    const effectivePrice = productPrice(basePrice, discount);

    if (restaurantId && restaurantId !== id) {
      toast.warning('Cart cleared — items were from another restaurant.');
    }
    addItem({
      menuItemId: item.id,
      name: item.name,
      price: effectivePrice,
      restaurantId: id,
      restaurantName: restaurant?.name || '',
      preparationTimeMinutes: productPreparationMinutes(item),
      imageUrl: item.image_url,
      restaurantBufferMinutes: restaurant?.preparation_buffer_minutes || 5,
      optionLabel: opt?.label ?? null,
    }, quantity);
    toast.success(`Added ${item.name}${opt ? ` (${opt.label})` : ''}`);
  };

  const filteredAndSortedItems = useMemo(() => {
    const inCategory = (item: any) => activeCategory === 'all' || (activeCategory === 'uncategorized' ? !item.category_id : item.category_id === activeCategory);
    let items: any[];
    if (search.trim() && smart.data && !smart.isError) {
      const byId = new Map((menuItems ?? []).map(m => [m.id, m]));
      items = smart.data.map(h => byId.get(h.item_id)).filter((m): m is NonNullable<typeof m> => !!m && inCategory(m));
    } else {
      items = menuItems?.filter(item => inCategory(item) &&
        (!search.trim() || item.name.toLowerCase().includes(search.trim().toLowerCase()))) || [];
    }

    switch (sortBy) {
      case 'price_low':
        items = [...items].sort((a, b) => a.price - b.price);
        break;
      case 'price_high':
        items = [...items].sort((a, b) => b.price - a.price);
        break;
      case 'name_asc':
        items = [...items].sort((a, b) => a.name.localeCompare(b.name));
        break;
      case 'discount':
        items = [...items].sort((a, b) => ((b as any).discount_percent || 0) - ((a as any).discount_percent || 0));
        break;
    }
    return items;
  }, [menuItems, activeCategory, search, sortBy, smart.data, smart.isError]);
  const smartHits = searching ? smart.data ?? [] : [];
  const correctedQuery = smartHits[0]?.corrected_query;
  const onlyAlternatives = smartHits.length > 0 && smartHits.every(h => h.match_type === 'corrected' || h.match_type === 'similar');
  const showCorrection = !!correctedQuery && correctedQuery !== search.trim().toLowerCase() && onlyAlternatives;

  const groceryCategories = useMemo(() => {
    const grouped = (categories ?? []).map(category => ({
      ...category,
      products: (menuItems ?? []).filter(item => item.category_id === category.id),
    }));
    const uncategorized = (menuItems ?? []).filter(item => !item.category_id);
    return uncategorized.length > 0
      ? [...grouped, { id: 'uncategorized', restaurant_id: id || '', name: 'More products', sort_order: grouped.length, products: uncategorized }]
      : grouped;
  }, [categories, menuItems, id]);

  const selectedCategoryName = activeCategory === 'uncategorized'
    ? 'More products'
    : categories?.find(category => category.id === activeCategory)?.name;
  const showGroceryCategories = grocery && activeCategory === 'all' && !search.trim();
  const foodSections = activeCategory === 'all' && !search.trim()
    ? [...(categories ?? []).map(c => ({ id: c.id, name: c.name, products: filteredAndSortedItems.filter(i => i.category_id === c.id) })), { id: 'other', name: 'More items', products: filteredAndSortedItems.filter(i => !i.category_id) }].filter(c => c.products.length > 0)
    : [{ id: activeCategory, name: selectedCategoryName || 'Menu', products: filteredAndSortedItems }];

  if (loadingRestaurant) {
    return (
      <DashboardLayout>
        <div className="space-y-4 max-w-3xl mx-auto">
          <Skeleton className="h-48 w-full rounded-2xl" />
          <Skeleton className="h-8 w-48" />
          <div className="space-y-4 mt-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-xl" />
            ))}
          </div>
        </div>
      </DashboardLayout>
    );
  }

  const closedLabel = outletClosedLabel(restaurant as any);

  if (!restaurant) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <h2 className="font-display font-semibold text-xl">Restaurant not found</h2>
          <Link to="/customer/browse" className="text-primary hover:underline mt-2 text-sm">
            Back to restaurants
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  if (productId) {
    const product = menuItems?.find(item => item.id === productId);
    return <DashboardLayout>{loadingMenu ? <Skeleton className="h-96 w-full" /> : product ? <ProductDetails key={product.id} item={product} grocery={grocery} outletName={restaurant.name} backTo={`/customer/restaurant/${id}`} disabled={!!closedLabel} onAdd={handleAddItem} /> : <div className="py-12 text-center"><h1 className="text-xl font-semibold">Product unavailable</h1><Button asChild variant="link"><Link to={`/customer/restaurant/${id}`}>Back to catalogue</Link></Button></div>}</DashboardLayout>;
  }

  return (
    <DashboardLayout>
      <div className="pb-28 md:pb-0 max-w-3xl mx-auto">
        <Link to="/customer/browse" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-4">
          <ArrowLeft className="w-4 h-4 mr-1.5" />
          Back
        </Link>

        <OutletInfoDialog open={infoOpen} onOpenChange={setInfoOpen} restaurant={restaurant as any} />

        <header className="mb-5 flex items-start gap-4 border-b pb-5">
          {restaurant.photo_url && <ProductImage src={restaurant.photo_url} name={restaurant.name} className="h-20 w-20" food />}
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h1 className="break-words text-xl font-semibold">{restaurant.name}</h1>
              <Button variant="ghost" size="icon" aria-label="Outlet info" onClick={() => setInfoOpen(true)}><Info /></Button>
            </div>
            <p className="mt-1 flex items-start gap-1 text-xs text-muted-foreground"><MapPin className="h-3.5 w-3.5 shrink-0" />{restaurant.address}</p>
            <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground"><Star className="h-3.5 w-3.5 text-primary" />{ratingData && ratingData.reviewCount > 0 ? `${ratingData.avgRating} (${ratingData.reviewCount})` : 'New'}<span>Pickup only</span></div>
          </div>
        </header>

        {closedLabel && (
          <div className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm">
            <p className="font-semibold text-destructive">{closedLabel}</p>
            <p className="text-muted-foreground">{closedLabel === 'Offline' ? 'This outlet is not taking orders right now.' : 'You can only pick a pickup time when the outlet is open.'}</p>
          </div>
        )}

        {/* Menu header with search + filter */}
        <div className="flex items-center gap-2 mb-4">
          {grocery && activeCategory !== 'all' ? <div className="flex-1" /> : <h2 className="font-display font-semibold text-lg flex-1">{grocery ? (search.trim() ? 'Search results' : 'Shop by Category') : 'Menu'}</h2>}
          <div className="relative flex-1 max-w-[200px]">
            <input
              type="text"
              placeholder={grocery ? 'Search products, brands, 500g…' : 'Search dishes…'}
              aria-label="Search this outlet"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-3 pr-3 py-1.5 rounded-xl border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="rounded-xl h-8 w-8">
                <ArrowUpDown className="w-3.5 h-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuLabel>Sort items</DropdownMenuLabel>
              {([
                ['default', 'Default'],
                ['price_low', 'Price: Low → High'],
                ['price_high', 'Price: High → Low'],
                ['name_asc', 'Name A-Z'],
                ['discount', 'Best Discount'],
              ] as [SortOption, string][]).map(([val, label]) => (
                <DropdownMenuCheckboxItem key={val} checked={sortBy === val} onCheckedChange={() => setSortBy(val)}>
                  {label}
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {searching && (
          <div className="-mt-2 mb-3 min-h-5 text-xs text-muted-foreground" aria-live="polite">
            {smart.isPending ? 'Searching…'
              : showCorrection ? <>Showing results for <span className="font-semibold text-foreground">“{correctedQuery}”</span></>
              : filteredAndSortedItems.length > 0 ? `${filteredAndSortedItems.length} ${filteredAndSortedItems.length === 1 ? 'match' : 'matches'}` : null}
          </div>
        )}

        {/* Category filter */}
        {!grocery && categories && categories.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-3 scrollbar-hide mb-2">
            <Button variant="ghost"
              onClick={() => setActiveCategory('all')}
              className={cn('px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors', activeCategory === 'all' ? 'bg-primary text-primary-foreground' : 'bg-card border border-border text-muted-foreground')}
            >
              All
            </Button>
            {categories.map(cat => (
              <Button variant="ghost"
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={cn('px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors', activeCategory === cat.id ? 'bg-primary text-primary-foreground' : 'bg-card border border-border text-muted-foreground')}
              >
                {cat.name}
              </Button>
            ))}
          </div>
        )}

        {grocery && activeCategory !== 'all' && (
          <div className="mb-4">
            <Button variant="ghost" size="sm" className="-ml-2 text-primary" onClick={() => { setActiveCategory('all'); window.scrollTo({ top: 0 }); }}>
              <ArrowLeft className="mr-1.5 h-4 w-4" />All Categories
            </Button>
            <div className="mt-1 flex items-baseline justify-between gap-3">
              <h2 className="font-display text-lg font-semibold">{selectedCategoryName || 'Products'}</h2>
              <span className="shrink-0 text-xs text-muted-foreground">{filteredAndSortedItems.length} {filteredAndSortedItems.length === 1 ? 'product' : 'products'}</span>
            </div>
          </div>
        )}

        {showGroceryCategories && groceryCategories.length > 0 && (
          <section className="mb-6" aria-label="Product categories">
            <div className="grid grid-cols-2 gap-3">
              {groceryCategories.map(category => (
                <Button
                  key={category.id}
                  type="button"
                  variant="outline"
                  onClick={() => { setActiveCategory(category.id); window.scrollTo({ top: 0 }); }}
                  className="h-auto min-h-28 min-w-0 flex-col items-stretch justify-start overflow-hidden rounded-lg bg-card p-3 text-left hover:border-primary hover:bg-card aria-pressed:border-primary aria-pressed:bg-primary/5"
                >
                  <span className="mb-2 block whitespace-normal break-words text-sm font-medium text-foreground">{category.name}</span>
                  <span className="grid h-20 grid-cols-2 grid-rows-2 gap-1 overflow-hidden rounded-lg bg-muted">
                    {category.products.slice(0, 4).map(product => (
                      <ProductImage key={product.id} src={product.image_url} name={product.name} className="h-full w-full" />
                    ))}
                  </span>
                  <span className="mt-2 block text-[11px] font-medium text-muted-foreground">{category.products.length} {category.products.length === 1 ? 'product' : 'products'}</span>
                </Button>
              ))}
            </div>
          </section>
        )}

        {showGroceryCategories && !loadingMenu ? null : loadingMenu ? (
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-xl" />
            ))}
          </div>
        ) : filteredAndSortedItems.length === 0 ? (
          <div className="text-center py-12 bg-card rounded-2xl border border-border">
            {searching && smart.isPending ? <p className="text-muted-foreground">Searching…</p> : searching ? (
              <div className="space-y-3 px-4">
                <p className="font-medium">No matches for “{search.trim()}”</p>
                <p className="text-sm text-muted-foreground">Try another spelling, a brand name, a pack size like 500g, or a Hindi/Hinglish name.</p>
                {(categories ?? []).length > 0 && (
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    {(categories ?? []).slice(0, 6).map(c => (
                      <Button key={c.id} variant="outline" size="sm" className="rounded-full" onClick={() => { setSearch(''); setActiveCategory(c.id); }}>Browse {c.name}</Button>
                    ))}
                  </div>
                )}
              </div>
            ) : <p className="text-muted-foreground">No menu items available right now.</p>}
          </div>
        ) : (
          <div className={grocery ? 'grid grid-cols-2 gap-3' : 'space-y-6'} aria-label={grocery ? 'Products' : 'Food menu'}>
            {(grocery ? [{ id: 'products', name: '', products: filteredAndSortedItems }] : foodSections).map(section => <section key={section.id} className={grocery ? 'contents' : 'space-y-3'}>
            {!grocery && <h2 className="border-b pb-2 text-base font-semibold">{section.name}</h2>}
            {section.products.map((item: any) => {
              const quantity = getCartQuantity(item.id);

              const discount = item.discount_percent || 0;
              const discountedPrice = discount > 0 ? item.price * (1 - discount / 100) : item.price;
              const options = productOptions(item.quantity_options);
              const hasOptions = options.length > 0;
              return (
                <article key={item.id} role="link" tabIndex={0} aria-label={`View ${item.name}`} onClick={(event) => { if (!(event.target as HTMLElement).closest('button')) setParams({ product: item.id }); }} onKeyDown={(event) => { if (event.target === event.currentTarget && event.key === 'Enter') setParams({ product: item.id }); }} className={cn('cursor-pointer bg-card rounded-lg border border-border p-3 hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring transition-colors', grocery ? 'flex min-w-0 flex-col gap-2' : 'flex gap-3')}>
                  <div className={cn('relative rounded-xl overflow-hidden shrink-0 bg-muted', grocery ? 'aspect-square w-full' : 'w-24 h-24 sm:w-28 sm:h-28')}>
                    <ProductImage src={item.image_url} name={item.name} food={!grocery} className="h-full w-full" />
                    {discount > 0 && (
                      <div className="absolute top-1 left-1 bg-accent text-accent-foreground text-[10px] font-bold px-1.5 py-0.5 rounded-lg flex items-center gap-0.5">
                        <Percent className="w-2.5 h-2.5" />{discount}% OFF
                      </div>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                    <div>
                      <h3 className="font-display font-semibold text-sm sm:text-base break-words">{item.name}</h3>
                      <p className={cn('text-xs text-muted-foreground mt-0.5 line-clamp-2', grocery && 'hidden')}>
                        {item.description}
                      </p>
                    </div>
                    <div className={cn('mt-2 flex gap-2', grocery ? 'items-end justify-between' : 'items-center justify-between')}>
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="font-semibold text-primary">{hasOptions ? 'from ' : ''}₹{(hasOptions ? Math.min(...options.map(o => discount > 0 ? o.price * (1 - discount / 100) : o.price)) : discountedPrice).toFixed(0)}</span>
                        {discount > 0 && (
                          <span className="text-xs text-muted-foreground line-through">₹{item.price}</span>
                        )}
                        {productPreparationMinutes(item) > 0 && <span className="text-xs text-muted-foreground flex items-center gap-1">
                          <Clock className="w-3 h-3" /> ~{productPreparationMinutes(item)} min
                        </span>}
                        {grocery && hasOptions && <span className="truncate text-[11px] text-muted-foreground">{options[0]?.label}</span>}
                      </div>
                      {hasOptions ? null : quantity > 0 ? (
                        <div className="flex items-center gap-1.5 bg-primary/10 rounded-lg px-1">
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-primary hover:bg-primary/20" onClick={() => updateQuantity(item.id, quantity - 1)}>
                            <Minus className="w-3.5 h-3.5" />
                          </Button>
                          <span className="w-5 text-center font-bold text-sm text-primary">{quantity}</span>
                          <Button size="icon" variant="ghost" className="h-7 w-7 text-primary hover:bg-primary/20" disabled={!!closedLabel} onClick={() => handleAddItem(item)}>
                            <Plus className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <Button size="sm" variant="outline" className="h-8 rounded-lg border-primary text-primary hover:bg-primary hover:text-primary-foreground" disabled={!!closedLabel} onClick={() => handleAddItem(item)}>
                          ADD
                        </Button>
                      )}
                    </div>
                    {hasOptions && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {options.map(opt => {
                          const q = getCartQuantity(item.id, opt.label);
                          const p = discount > 0 ? opt.price * (1 - discount / 100) : opt.price;
                          return q > 0 ? (
                            <div key={opt.label} className="flex items-center gap-1 rounded-lg bg-primary/10 px-1 text-xs font-semibold text-primary">
                              <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${opt.label}`} className="h-7 w-7 p-1" onClick={() => updateQuantity(lineKeyOf({ menuItemId: item.id, optionLabel: opt.label }), q - 1)}><Minus className="w-3 h-3" /></Button>
                              {opt.label} ×{q}
                              <Button type="button" variant="ghost" size="icon" aria-label={`Add ${opt.label}`} className="h-7 w-7 p-1" disabled={!!closedLabel} onClick={() => handleAddItem(item, opt)}><Plus className="w-3 h-3" /></Button>
                            </div>
                          ) : (
                            <Button variant="outline" key={opt.label} type="button" disabled={!!closedLabel} onClick={() => handleAddItem(item, opt)}
                              className="h-auto whitespace-normal rounded-lg border border-primary px-2 py-1 text-xs font-medium text-primary hover:bg-primary hover:text-primary-foreground">
                              {opt.label} · ₹{p.toFixed(2)}
                            </Button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
            </section>)}
          </div>
        )}

        {/* Sticky cart bar */}
        {totalItems > 0 && (
          <div className="fixed bottom-24 md:bottom-4 left-0 right-0 p-4 md:left-64 z-40">
            <Link to="/customer/cart">
              <div className="gradient-primary text-primary-foreground rounded-2xl px-5 py-3.5 flex items-center justify-between shadow-xl">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5" />
                  <span className="font-semibold">{totalItems} item{totalItems > 1 ? 's' : ''}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold">₹{totalAmount.toFixed(0)}</span>
                  <span className="text-sm opacity-80">→</span>
                </div>
              </div>
            </Link>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
