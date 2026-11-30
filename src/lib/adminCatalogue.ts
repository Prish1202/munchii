export interface AdminCatalogueOutlet {
  id: string;
  name: string;
  city: string | null;
  area: string | null;
  outlet_code: string | null;
  merchant_type: string;
  verification_status: string;
  is_active: boolean;
}

export function filterVerifiedOutlets<T extends AdminCatalogueOutlet>(outlets: T[], search: string): T[] {
  const query = search.trim().toLocaleLowerCase();
  return outlets.filter(outlet => {
    if (outlet.verification_status !== 'verified') return false;
    if (!query) return true;
    return [outlet.name, outlet.city, outlet.area, outlet.outlet_code, outlet.merchant_type]
      .some(value => value?.toLocaleLowerCase().includes(query));
  });
}
