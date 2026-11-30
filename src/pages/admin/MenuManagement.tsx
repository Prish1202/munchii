import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Search, Store } from 'lucide-react';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/integrations/supabase/client';
import { AdminCatalogueOutlet, filterVerifiedOutlets } from '@/lib/adminCatalogue';
import { merchantTerms } from '@/lib/merchantTerms';
import { MenuCatalogue } from '@/pages/restaurant/MenuManagement';

export default function AdminMenuManagement() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const selectedId = searchParams.get('outlet');

  const { data: outlets = [], isLoading, error } = useQuery({
    queryKey: ['admin', 'catalogue-outlets'],
    queryFn: async () => {
      const { data, error: queryError } = await supabase
        .from('restaurants')
        .select('id, name, city, area, outlet_code, merchant_type, verification_status, is_active')
        .eq('verification_status', 'verified')
        .order('name', { ascending: true });
      if (queryError) throw queryError;
      return data as AdminCatalogueOutlet[];
    },
  });

  const filtered = filterVerifiedOutlets(outlets, search);
  const selected = outlets.find(outlet => outlet.id === selectedId && outlet.verification_status === 'verified');

  const selectOutlet = (id?: string) => {
    setSearchParams(id ? { outlet: id } : {});
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Menu Management</h1>
            <p className="text-muted-foreground">Manage the live catalogue of any verified outlet.</p>
          </div>
          {selected && (
            <Button variant="outline" onClick={() => selectOutlet()}>
              <ArrowLeft className="mr-2 h-4 w-4" />Change outlet
            </Button>
          )}
        </div>

        {!selected && (
          <>
            <div className="relative max-w-xl">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Search by outlet, city, area or outlet code"
                className="pl-9"
                aria-label="Search verified outlets"
              />
            </div>

            {isLoading ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, index) => <Skeleton key={index} className="h-32 rounded-xl" />)}
              </div>
            ) : error ? (
              <Card><CardContent className="p-6 text-sm text-destructive">Could not load verified outlets. Please refresh and try again.</CardContent></Card>
            ) : filtered.length === 0 ? (
              <Card><CardContent className="p-8 text-center text-muted-foreground">No verified outlets match your search.</CardContent></Card>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map(outlet => {
                  const terms = merchantTerms(outlet.merchant_type);
                  return (
                    <button
                      key={outlet.id}
                      type="button"
                      onClick={() => selectOutlet(outlet.id)}
                      className="rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <Store className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h2 className="truncate font-semibold">{outlet.name}</h2>
                            <Badge variant={outlet.is_active ? 'default' : 'secondary'}>{outlet.is_active ? 'Online' : 'Offline'}</Badge>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">{terms.catalog}</p>
                          <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span className="truncate">{[outlet.area, outlet.city].filter(Boolean).join(', ') || 'Location not added'}</span>
                          </p>
                          {outlet.outlet_code && <p className="mt-1 text-xs text-muted-foreground">Outlet code: {outlet.outlet_code}</p>}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {selected && (
          <div className="space-y-5">
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="text-xs text-muted-foreground">Managing live catalogue for</p>
                  <h2 className="font-semibold">{selected.name}</h2>
                </div>
                <Badge variant="secondary">Verified outlet</Badge>
              </CardContent>
            </Card>
            <MenuCatalogue key={selected.id} restaurant={selected} />
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
