/// <reference types="node" />
import { describe, test } from 'node:test';
import { deepStrictEqual } from 'node:assert';
import { AdminCatalogueOutlet, filterVerifiedOutlets } from './adminCatalogue';

const outlets: AdminCatalogueOutlet[] = [
  { id: 'verified-1', name: 'Spice Garden', city: 'Delhi', area: 'North Campus', outlet_code: 'SPIC2326', merchant_type: 'restaurant', verification_status: 'verified', is_active: true },
  { id: 'pending-1', name: 'Pending Cafe', city: 'Delhi', area: null, outlet_code: null, merchant_type: 'canteen', verification_status: 'pending', is_active: false },
  { id: 'verified-2', name: 'Daily Needs', city: 'Noida', area: 'Sector 18', outlet_code: 'DAIL1000', merchant_type: 'grocery', verification_status: 'verified', is_active: true },
];

describe('admin catalogue outlet selection', () => {
  test('only verified outlets are available to manage', () => {
    deepStrictEqual(filterVerifiedOutlets(outlets, '').map(outlet => outlet.id), ['verified-1', 'verified-2']);
    deepStrictEqual(filterVerifiedOutlets(outlets, 'Pending Cafe'), []);
  });

  test('search selects verified outlets by name, location or outlet code', () => {
    deepStrictEqual(filterVerifiedOutlets(outlets, 'spice').map(outlet => outlet.id), ['verified-1']);
    deepStrictEqual(filterVerifiedOutlets(outlets, 'noida').map(outlet => outlet.id), ['verified-2']);
    deepStrictEqual(filterVerifiedOutlets(outlets, 'SPIC2326').map(outlet => outlet.id), ['verified-1']);
  });
});
