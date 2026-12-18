import { ProductOptionsFields, ProductOptionsValue, cleanOptions } from '@/components/restaurant/ProductOptionsFields';
import { MenuPhotoImport } from '@/components/restaurant/MenuPhotoImport';
import { BulkCsvImport } from '@/components/restaurant/BulkCsvImport';
import { ProductPhotoInput } from '@/components/restaurant/ProductPhotoInput';
import { ProductMetadataFields, emptyMetadata, metadataPayload, ProductMetadata } from '@/components/restaurant/ProductMetadataFields';
import { cleanupProductPhoto } from '@/lib/productPhotoStorage';
import { FULFILLMENT_LABELS, isGrocery, merchantTerms, QUANTITY_LABELS, usesPrepTime } from '@/lib/merchantTerms';
import { useState, useRef, useEffect } from 'react';
import { useB2Upload } from '@/hooks/useB2Upload';
import { Link } from 'react-router-dom';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { 
  useMyRestaurant, 
  useMyMenuItems, 
  useCreateMenuItem, 
  useUpdateMenuItem,
  useDeleteMenuItem,
  useMyMenuCategories,
  useCreateMenuCategory,
  useDeleteMenuCategory,
} from '@/hooks/useMenuManagement';
import { useMenuCatalogueRealtime } from '@/hooks/useMenuCatalogueRealtime';
import { 
  Plus, 
  Pencil, 
  Trash2,
  UtensilsCrossed,
  ImagePlus,
  Percent,
  FolderPlus,
  X
} from 'lucide-react';
import { toast } from 'sonner';

export interface CatalogueRestaurant {
  id: string;
  name?: string;
  merchant_type?: string | null;
}

export function MenuCatalogue({ restaurant }: { restaurant: CatalogueRestaurant }) {
  useMenuCatalogueRealtime(restaurant.id);
  const { data: menuItems, isLoading } = useMyMenuItems(restaurant.id);
  const { data: categories } = useMyMenuCategories(restaurant.id);
  const createItem = useCreateMenuItem(restaurant.id);
  const updateItem = useUpdateMenuItem();
  const deleteItem = useDeleteMenuItem();
  const createCategory = useCreateMenuCategory(restaurant.id);
  const deleteCategory = useDeleteMenuCategory();
  
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newMetadata, setNewMetadata] = useState<ProductMetadata>({ ...emptyMetadata });
  const [editMetadata, setEditMetadata] = useState<ProductMetadata>({ ...emptyMetadata });
  const addProductId = useRef(crypto.randomUUID());
  const originalEditPhoto = useRef('');
  const pendingPhotos = useRef(new Set<string>());
  const recordPhoto = (url: string, target: 'add' | 'edit') => {
    pendingPhotos.current.add(url);
    if (target === 'add') setNewItem(prev => ({ ...prev, image_url: url }));
    else setEditingItem(prev => prev ? { ...prev, image_url: url } : null);
  };
  const cleanPending = () => { for (const url of pendingPhotos.current) void cleanupProductPhoto(url); pendingPhotos.current.clear(); };
  useEffect(() => () => { for (const url of pendingPhotos.current) void cleanupProductPhoto(url); }, []);
  const [editingItem, setEditingItem] = useState<{ id: string; name: string; price: number; description?: string; discount_percent?: number; image_url?: string; category_id?: string | null; preparation_time_minutes?: number; tags?: string; opts: ProductOptionsValue } | null>(null);
  const [newItem, setNewItem] = useState({ name: '', price: '', description: '', discount_percent: '', image_url: '', category_id: '', preparation_time_minutes: '10' });
  const grocery = isGrocery((restaurant as any)?.merchant_type);
  const terms = merchantTerms((restaurant as any)?.merchant_type);
  const defaultOpts = (): ProductOptionsValue => ({ fulfillment_type: grocery ? 'READY_TO_PICK' : 'PREPARE', quantity_type: 'FIXED', quantity_options: [] });
  const [newOpts, setNewOpts] = useState<ProductOptionsValue>({ fulfillment_type: 'PREPARE', quantity_type: 'FIXED', quantity_options: [] });
  const [uploading, setUploading] = useState(false);
  const [editUploading, setEditUploading] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [showCategoryDialog, setShowCategoryDialog] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const addFileRef = useRef<HTMLInputElement>(null);
  const editFileRef = useRef<HTMLInputElement>(null);

  const { upload: b2Upload } = useB2Upload();

  const uploadImage = async (file: File): Promise<string> => {
    const result = await b2Upload(file, 'menu-images', { imagePurpose: 'catalog' });
    if (!result) throw new Error('Upload failed');
    return result.publicUrl;
  };

  const handleImageUpload = async (file: File, target: 'add' | 'edit') => {
    const setter = target === 'add' ? setUploading : setEditUploading;
    setter(true);
    try {
      const url = await uploadImage(file);
      if (target === 'add') {
        setNewItem(prev => ({ ...prev, image_url: url }));
      } else if (editingItem) {
        setEditingItem(prev => prev ? { ...prev, image_url: url } : null);
      }
    } catch {
      toast.error('Failed to upload image');
    }
    setter(false);
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.name.trim() || !newItem.price) {
      toast.error('Please fill all required fields');
      return;
    }
    if (!newItem.image_url) {
      toast.error(grocery ? 'Please upload a product image' : 'Please upload a food image');
      return;
    }
    
    if (!(parseFloat(newItem.price) > 0)) { toast.error('Please enter a valid price'); return; }
    try { await createItem.mutateAsync({
      ...(grocery ? metadataPayload(newMetadata, parseFloat(newItem.price)) : {}),
      name: newItem.name.trim(),
      price: parseFloat(newItem.price),
      image_url: newItem.image_url,
      description: newItem.description.trim() || undefined,
      discount_percent: newItem.discount_percent ? parseFloat(newItem.discount_percent) : undefined,
      category_id: newItem.category_id || undefined,
      preparation_time_minutes: usesPrepTime(newOpts.fulfillment_type) ? Math.min(180, Math.max(1, parseInt(newItem.preparation_time_minutes) || 10)) : 1,
      ...cleanOptions(newOpts),
    }); } catch (e) { if (e instanceof Error) toast.error(e.message); return; }
    cleanPending();
    setNewMetadata({ ...emptyMetadata });
    addProductId.current = crypto.randomUUID();
    setNewOpts(defaultOpts());
    
    setNewItem({ name: '', price: '', description: '', discount_percent: '', image_url: '', category_id: '', preparation_time_minutes: '10' });
    setIsAddOpen(false);
  };

  const handleUpdateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    
    try { await updateItem.mutateAsync({
      ...(grocery ? metadataPayload(editMetadata, editingItem.price) : {}),
      id: editingItem.id,
      name: editingItem.name.trim(),
      price: editingItem.price,
      image_url: editingItem.image_url,
      description: editingItem.description,
      discount_percent: editingItem.discount_percent,
      category_id: editingItem.category_id,
      preparation_time_minutes: usesPrepTime(editingItem.opts.fulfillment_type) ? Math.min(180, Math.max(1, editingItem.preparation_time_minutes || 10)) : 1,
      ...cleanOptions(editingItem.opts),
      search_tags: (editingItem.tags || '').split(',').map(t => t.trim()).filter(Boolean).slice(0, 40),
    } as any); } catch (e) { if (e instanceof Error) toast.error(e.message); return; }
    if (grocery && originalEditPhoto.current !== editingItem.image_url) void cleanupProductPhoto(originalEditPhoto.current);
    cleanPending();
    
    setEditingItem(null);
  };

  const handleToggleAvailable = async (id: string, available: boolean) => {
    updateItem.mutate({ id, available: !available });
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this item?')) {
      deleteItem.mutate(id);
    }
  };

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) return;
    try { await createCategory.mutateAsync(newCategoryName.trim()); } catch { return; }
    setNewCategoryName('');
    setShowCategoryDialog(false);
  };

  const handleDeleteCategory = async (id: string) => {
    if (confirm('Delete this category? Items in it will become uncategorized.')) {
      deleteCategory.mutate(id);
    }
  };

  const filteredItems = menuItems?.filter(item => {
    if (activeCategory === 'all') return true;
    if (activeCategory === 'uncategorized') return !item.category_id;
    return item.category_id === activeCategory;
  });

  const getCategoryName = (categoryId: string | null) => {
    if (!categoryId) return null;
    return categories?.find(c => c.id === categoryId)?.name || null;
  };

  return (
    <>
      <div className="mx-auto max-w-3xl space-y-6 pb-24 md:pb-8">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-display font-bold">{terms.catalog}</h1>
            <p className="text-muted-foreground">Availability, pricing and {grocery ? 'product options' : 'preparation time'}.</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {grocery && <BulkCsvImport restaurantId={restaurant.id} categories={categories || []} />}
            <MenuPhotoImport restaurantId={restaurant.id} merchantType={restaurant.merchant_type} categories={categories || []} />
            <Button variant="outline" className="rounded-xl" onClick={() => setShowCategoryDialog(true)}>
              <FolderPlus className="w-4 h-4 mr-2" />
              Category
            </Button>
            <Dialog open={isAddOpen} onOpenChange={o => { if (uploading || createItem.isPending) return; if (o) setNewOpts(defaultOpts()); else { cleanPending(); setNewItem(prev => ({ ...prev, image_url: '' })); } setIsAddOpen(o); }}>
              <DialogTrigger asChild>
                <Button className="gradient-primary text-primary-foreground rounded-xl">
                  <Plus className="w-4 h-4 mr-2" />
                  Add {terms.item}
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle className="font-display">Add {terms.item}</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleAddItem} className="space-y-4">
                  {/* Image Upload */}
                  <div className="space-y-2">
                    <Label>{grocery ? 'Product' : 'Food'} image <span className="text-destructive">*</span></Label>
                    {grocery ? <ProductPhotoInput value={newItem.image_url} restaurantId={restaurant.id} productId={addProductId.current} onChange={url => recordPhoto(url, 'add')} onBusyChange={setUploading} /> : <>
                    <input ref={addFileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleImageUpload(f, 'add'); }} />
                    {newItem.image_url ? (
                      <div className="relative rounded-xl overflow-hidden">
                        <img src={newItem.image_url} alt="Preview" className="w-full h-40 object-cover" />
                        <button type="button" onClick={() => addFileRef.current?.click()} className="absolute inset-0 bg-black/40 flex items-center justify-center text-white text-sm font-medium opacity-0 hover:opacity-100 transition-opacity">
                          Change Image
                        </button>
                      </div>
                    ) : (
                      <button type="button" onClick={() => addFileRef.current?.click()} disabled={uploading} className="w-full h-40 border-2 border-dashed border-border rounded-xl flex flex-col items-center justify-center gap-2 text-muted-foreground hover:border-primary hover:text-primary transition-colors">
                        <ImagePlus className="w-8 h-8" />
                        <span className="text-sm">{uploading ? 'Uploading...' : `Upload ${grocery ? 'product' : 'food'} image`}</span>
                      </button>
                    )}
                    </>}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="name">{terms.item} name <span className="text-destructive">*</span></Label>
                    <Input id="name" placeholder="e.g., Butter Chicken" value={newItem.name} onChange={(e) => setNewItem(prev => ({ ...prev, name: e.target.value }))} required className="rounded-xl" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="price">Price (₹) <span className="text-destructive">*</span></Label>
                    <Input id="price" type="number" placeholder="e.g., 350" min="0" step="0.01" value={newItem.price} onChange={(e) => setNewItem(prev => ({ ...prev, price: e.target.value }))} required className="rounded-xl" />
                  </div>
                  {categories && categories.length > 0 && (
                    <div className="space-y-2">
                      <Label>Category</Label>
                      <Select value={newItem.category_id} onValueChange={(v) => setNewItem(prev => ({ ...prev, category_id: v }))}>
                        <SelectTrigger aria-label="Product category" className="rounded-xl"><SelectValue placeholder="Select category" /></SelectTrigger>
                        <SelectContent>
                          {categories.map(cat => (
                            <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="description">Description <span className="text-muted-foreground text-xs">(optional)</span></Label>
                    <Textarea id="description" placeholder={grocery ? 'Describe the product…' : 'Describe the dish…'} value={newItem.description} onChange={(e) => setNewItem(prev => ({ ...prev, description: e.target.value }))} className="rounded-xl resize-none" rows={2} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="discount">Discount % <span className="text-muted-foreground text-xs">(optional)</span></Label>
                    <Input id="discount" type="number" placeholder="e.g., 10" min="0" max="100" value={newItem.discount_percent} onChange={(e) => setNewItem(prev => ({ ...prev, discount_percent: e.target.value }))} className="rounded-xl" />
                  </div>
                  {grocery && <><ProductMetadataFields value={newMetadata} onChange={setNewMetadata} /><ProductOptionsFields value={newOpts} onChange={setNewOpts} /></>}
                  {!grocery && (
                    <div className="flex items-center justify-between rounded-xl border border-border p-3">
                      <div>
                        <p className="text-sm font-medium">Ready instantly</p>
                        <p className="text-xs text-muted-foreground">No preparation needed (e.g. packaged drinks)</p>
                      </div>
                      <Switch checked={newOpts.fulfillment_type === 'READY_TO_PICK'} onCheckedChange={(v) => setNewOpts(o => ({ ...o, fulfillment_type: v ? 'READY_TO_PICK' : 'PREPARE' }))} />
                    </div>
                  )}
                  
                  {usesPrepTime(newOpts.fulfillment_type) && <div className="space-y-2">
                    <Label htmlFor="prep">Preparation Time (minutes)</Label>
                    <Input id="prep" type="number" placeholder="e.g., 12" min="1" max="180" value={newItem.preparation_time_minutes} onChange={(e) => setNewItem(prev => ({ ...prev, preparation_time_minutes: e.target.value }))} className="rounded-xl" />
                    <p className="text-xs text-muted-foreground">Shown to customers as ~N min and used to offer pickup windows.</p>
                  </div>}
                  <Button type="submit" className="w-full rounded-xl gradient-primary text-primary-foreground" disabled={createItem.isPending || uploading}>
                    {createItem.isPending ? 'Adding...' : `Add ${terms.item}`}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Category filter pills */}
        {categories && categories.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
            <button
              onClick={() => setActiveCategory('all')}
              className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${activeCategory === 'all' ? 'bg-primary text-primary-foreground' : 'bg-card border border-border text-muted-foreground hover:text-foreground'}`}
            >
              All {terms.catalog}
            </button>
            {categories.map(cat => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 ${activeCategory === cat.id ? 'bg-primary text-primary-foreground' : 'bg-card border border-border text-muted-foreground hover:text-foreground'}`}
              >
                {cat.name}
                <button
                  onClick={(e) => { e.stopPropagation(); handleDeleteCategory(cat.id); }}
                  className="ml-1 hover:text-destructive"
                >
                  <X className="w-3 h-3" />
                </button>
              </button>
            ))}
            <button
              onClick={() => setActiveCategory('uncategorized')}
              className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${activeCategory === 'uncategorized' ? 'bg-primary text-primary-foreground' : 'bg-card border border-border text-muted-foreground hover:text-foreground'}`}
            >
              Uncategorized
            </button>
          </div>
        )}

        {/* Menu Items */}
        {isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-2xl" />
            ))}
          </div>
        ) : filteredItems?.length === 0 ? (
          <Card className="rounded-2xl">
            <CardContent className="p-8 text-center">
              <UtensilsCrossed className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="font-semibold mb-2">No menu items yet</h3>
              <p className="text-sm text-muted-foreground mb-4">Add your first menu item to start receiving orders</p>
              <Button onClick={() => { setNewOpts(defaultOpts()); setIsAddOpen(true); }} className="rounded-xl">
                <Plus className="w-4 h-4 mr-2" />
                Add First Item
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {filteredItems?.map((item) => {
              const catName = getCategoryName(item.category_id);
              return (
            <Card key={item.id} className={`rounded-lg ${!item.available ? 'opacity-60' : ''}`}>
                  <CardContent className="p-3">
                    <div className="flex gap-3">
                      {item.image_url && (
                        <div className="w-20 h-20 rounded-xl overflow-hidden shrink-0">
                          <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                        </div>
                      )}
                      
                      <div className="flex-1 min-w-0 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-semibold truncate">{item.name}</h3>
                            {!item.available && (
                              <span className="text-xs bg-muted px-2 py-0.5 rounded-lg">Disabled</span>
                            )}
                            {item.discount_percent > 0 && (
                              <span className="text-xs bg-accent/10 text-accent px-2 py-0.5 rounded-lg font-medium flex items-center gap-0.5">
                                <Percent className="w-3 h-3" />{item.discount_percent}% off
                              </span>
                            )}
                          </div>
                          {catName && (
                            <Badge variant="secondary" className="text-[10px] mt-0.5">{catName}</Badge>
                          )}
                          {item.description && (
                            <p className="text-xs text-muted-foreground truncate mt-0.5">{item.description}</p>
                          )}
                           <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                             <span className="font-semibold text-primary">₹{Number(item.price).toFixed(2)}</span>
                             {grocery ? (
                               <>
                                 <span className="text-muted-foreground">{QUANTITY_LABELS[((item as any).quantity_type || 'FIXED') as keyof typeof QUANTITY_LABELS]}</span>
                                 <span className="text-muted-foreground">{FULFILLMENT_LABELS[((item as any).fulfillment_type || 'READY_TO_PICK') as keyof typeof FULFILLMENT_LABELS]}</span>
                               </>
                             ) : (
                               <span className="text-muted-foreground">Prep: {item.preparation_time_minutes || 10} min</span>
                             )}
                           </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs text-muted-foreground hidden sm:inline">Available</span>
                            <Switch checked={item.available} onCheckedChange={() => handleToggleAvailable(item.id, item.available)} />
                          </div>

                          <Dialog open={editingItem?.id === item.id} onOpenChange={(open) => { if (!open && !editUploading && !updateItem.isPending) { cleanPending(); setEditingItem(null); } }}>
                            <DialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="rounded-xl" aria-label={`Edit ${item.name}`} onClick={() => { originalEditPhoto.current = item.image_url || ''; setEditMetadata(Object.fromEntries(Object.keys(emptyMetadata).map(key => [key, (item as any)[key] == null ? '' : String((item as any)[key])])) as ProductMetadata); setEditingItem({ id: item.id, name: item.name, price: Number(item.price), description: item.description || '', discount_percent: item.discount_percent || 0, image_url: item.image_url || '', category_id: item.category_id, preparation_time_minutes: item.preparation_time_minutes || 10, tags: ((item as any).search_tags || []).join(', '), opts: { fulfillment_type: ((item as any).fulfillment_type || 'PREPARE'), quantity_type: ((item as any).quantity_type || 'FIXED'), quantity_options: Array.isArray((item as any).quantity_options) ? (item as any).quantity_options : [] } }); }}>
                                <Pencil className="w-4 h-4" />
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
                              <DialogHeader>
                                <DialogTitle className="font-display">{grocery ? 'Edit Product' : 'Edit Menu Item'}</DialogTitle>
                              </DialogHeader>
                              <form onSubmit={handleUpdateItem} className="space-y-4">
                                <div className="space-y-2">
                                  <Label>{grocery ? 'Product image' : 'Food image'}</Label>
                                  {grocery && editingItem ? <ProductPhotoInput value={editingItem.image_url || ''} restaurantId={restaurant.id} productId={editingItem.id} onChange={url => recordPhoto(url, 'edit')} onBusyChange={setEditUploading} /> : <>
                                  <input ref={editFileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleImageUpload(f, 'edit'); }} />
                                  {editingItem?.image_url ? (
                                    <div className="relative rounded-xl overflow-hidden">
                                      <img src={editingItem.image_url} alt="Preview" className="w-full h-40 object-cover" />
                                      <button type="button" onClick={() => editFileRef.current?.click()} className="absolute inset-0 bg-black/40 flex items-center justify-center text-white text-sm font-medium opacity-0 hover:opacity-100 transition-opacity">
                                        {editUploading ? 'Uploading...' : 'Change Image'}
                                      </button>
                                    </div>
                                  ) : (
                                    <button type="button" onClick={() => editFileRef.current?.click()} disabled={editUploading} className="w-full h-32 border-2 border-dashed border-border rounded-xl flex flex-col items-center justify-center gap-2 text-muted-foreground hover:border-primary transition-colors">
                                      <ImagePlus className="w-6 h-6" />
                                      <span className="text-sm">{editUploading ? 'Uploading...' : 'Upload Image'}</span>
                                    </button>
                                  )}
                                  </>}
                                </div>
                                <div className="space-y-2">
                                  <Label htmlFor="edit-name">Item Name</Label>
                                  <Input id="edit-name" value={editingItem?.name || ''} onChange={(e) => setEditingItem(prev => prev ? { ...prev, name: e.target.value } : null)} required className="rounded-xl" />
                                </div>
                                <div className="space-y-2">
                                  <Label htmlFor="edit-price">Price (₹)</Label>
                                  <Input id="edit-price" type="number" min="0" step="0.01" value={editingItem?.price || ''} onChange={(e) => setEditingItem(prev => prev ? { ...prev, price: parseFloat(e.target.value) } : null)} required className="rounded-xl" />
                                </div>
                                {categories && categories.length > 0 && (
                                  <div className="space-y-2">
                                    <Label>Category</Label>
                                    <Select value={editingItem?.category_id || 'none'} onValueChange={(v) => setEditingItem(prev => prev ? { ...prev, category_id: v === 'none' ? null : v } : null)}>
                                      <SelectTrigger aria-label="Edit product category" className="rounded-xl"><SelectValue /></SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="none">No Category</SelectItem>
                                        {categories.map(cat => (
                                          <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>
                                )}
                                <div className="space-y-2">
                                  <Label htmlFor="edit-desc">Description</Label>
                                  <Textarea id="edit-desc" value={editingItem?.description || ''} onChange={(e) => setEditingItem(prev => prev ? { ...prev, description: e.target.value } : null)} className="rounded-xl resize-none" rows={2} />
                                </div>
                                <div className="space-y-2">
                                  <Label htmlFor="edit-tags">Search tags <span className="text-muted-foreground text-xs">(comma separated)</span></Label>
                                  <Input id="edit-tags" placeholder="e.g. pyaaz, kanda, प्याज" maxLength={1500} value={editingItem?.tags || ''} onChange={(e) => setEditingItem(prev => prev ? { ...prev, tags: e.target.value } : null)} className="rounded-xl" />
                                  <p className="text-xs text-muted-foreground">Other names customers may type: Hindi, Hinglish, regional names or common misspellings.</p>
                                </div>
                                <div className="space-y-2">
                                  <Label htmlFor="edit-discount">Discount %</Label>
                                  <Input id="edit-discount" type="number" min="0" max="100" value={editingItem?.discount_percent || ''} onChange={(e) => setEditingItem(prev => prev ? { ...prev, discount_percent: parseFloat(e.target.value) || 0 } : null)} className="rounded-xl" />
                                </div>
                                {grocery && editingItem && <ProductMetadataFields value={editMetadata} onChange={setEditMetadata} />}
                                {grocery && editingItem && <ProductOptionsFields value={editingItem.opts} onChange={opts => setEditingItem(prev => prev ? { ...prev, opts } : null)} />}
                                {!grocery && editingItem && (
                                  <div className="flex items-center justify-between rounded-xl border border-border p-3">
                                    <div>
                                      <p className="text-sm font-medium">Ready instantly</p>
                                      <p className="text-xs text-muted-foreground">No preparation needed</p>
                                    </div>
                                    <Switch checked={editingItem.opts.fulfillment_type === 'READY_TO_PICK'} onCheckedChange={(v) => setEditingItem(prev => prev ? { ...prev, opts: { ...prev.opts, fulfillment_type: v ? 'READY_TO_PICK' : 'PREPARE' } } : null)} />
                                  </div>
                                )}
                                {usesPrepTime(editingItem?.opts.fulfillment_type) && <div className="space-y-2">
                                  <Label htmlFor="edit-prep">Preparation Time (minutes)</Label>
                                  <Input id="edit-prep" type="number" min="1" max="180" value={editingItem?.preparation_time_minutes ?? 10} onChange={(e) => setEditingItem(prev => prev ? { ...prev, preparation_time_minutes: parseInt(e.target.value) || 10 } : null)} className="rounded-xl" />
                                </div>}
                                <Button type="submit" className="w-full rounded-xl gradient-primary text-primary-foreground" disabled={updateItem.isPending || editUploading}>
                                  {updateItem.isPending ? 'Saving...' : 'Save Changes'}
                                </Button>
                              </form>
                            </DialogContent>
                          </Dialog>

                          <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive rounded-xl" onClick={() => handleDelete(item.id)} disabled={deleteItem.isPending}>
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Category Dialog */}
      <Dialog open={showCategoryDialog} onOpenChange={setShowCategoryDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display">Manage Categories</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex gap-2">
              <Input
                placeholder="Category name..."
                value={newCategoryName}
                onChange={e => setNewCategoryName(e.target.value)}
                className="rounded-xl"
                onKeyDown={e => e.key === 'Enter' && handleAddCategory()}
              />
              <Button onClick={handleAddCategory} disabled={createCategory.isPending} className="rounded-xl">
                <Plus className="w-4 h-4" />
              </Button>
            </div>
            {categories && categories.length > 0 && (
              <div className="space-y-2">
                {categories.map(cat => (
                  <div key={cat.id} className="flex items-center justify-between bg-secondary/50 rounded-xl px-3 py-2">
                    <span className="text-sm font-medium">{cat.name}</span>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => handleDeleteCategory(cat.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {(!categories || categories.length === 0) && (
              <p className="text-sm text-muted-foreground text-center py-4">No categories yet. Add one above!</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default function MenuManagement() {
  const { data: restaurant } = useMyRestaurant();

  if (!restaurant) {
    return (
      <DashboardLayout>
        <div className="text-center py-12">
          <p className="text-muted-foreground">Please set up your restaurant first.</p>
          <Link to="/restaurant/settings" className="text-primary hover:underline">
            Go to Settings
          </Link>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <MenuCatalogue restaurant={restaurant} />
    </DashboardLayout>
  );
}