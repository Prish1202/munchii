import { describe, expect, it } from 'bun:test';
import { parseCatalogueCsv, validateCatalogueRows, csvText, csvPayload } from './catalogueCsv';
const cats = [{id:'cat',name:'Snacks'}];
const read = (text: string) => validateCatalogueRows(parseCatalogueCsv(text), cats, []);
describe('Mart CSV import', () => {
 it('reads quoted commas, newlines, Unicode and Excel BOM', () => { const rows = read('\uFEFFproduct name,category,selling price,description\r\n"चिप्स, Salt",Snacks,20,"one\npack"'); expect(rows[0].errors).toEqual([]); expect(rows[0].values.description).toBe('one\npack'); });
 it('accepts semicolon-delimited Sheets exports', () => expect(read('product name;category;selling price\nMilk;Snacks;20')[0].errors).toEqual([]));
 it('requires headers and rejects malformed quotes', () => { expect(() => parseCatalogueCsv('name,price\na,2')).toThrow('Missing required'); expect(() => parseCatalogueCsv('product name,category,selling price\n"Bad,Snacks,3')).toThrow(); });
 it('flags invalid prices, categories, MRP, quantity, stock and availability', () => { const row = read('product name,category,selling price,MRP,quantity,stock,availability\nTea,Other,-2,-4,0,-1,maybe')[0]; expect(row.errors.length).toBeGreaterThanOrEqual(6); });
 it('flags both duplicate rows and existing SKU/barcode without overwrites', () => { const rows = parseCatalogueCsv('product name,category,selling price,SKU,barcode\nTea,Snacks,20,ONE,123\nTea,Snacks,20,TWO,456'); const checked = validateCatalogueRows(rows,cats,[{name:'Coffee',sku:'one',barcode:'456'}]); expect(checked[0].errors.join()).toContain('Existing sku'); expect(checked[1].errors.join()).toContain('Existing barcode'); expect(checked.every(r => r.errors.some(e => e.includes('Duplicate')))).toBe(true); });
 it('rejects unsafe image URLs and preserves barcode leading zeros', () => { const row = read('product name,category,selling price,barcode,image URL\nTea,Snacks,20,00123,javascript:alert(1)')[0]; expect(row.errors.join()).toContain('HTTPS'); expect(csvPayload(row,cats).barcode).toBe('00123'); });
 it('neutralizes formulas and quotes reports safely', () => expect(csvText([['=WEBSERVICE("bad")','Tea,pack']])).toContain("'=WEBSERVICE"));
 it('keeps retry IDs stable and availability off by default', () => { const row = read('product name,category,selling price\nTea,Snacks,20')[0]; expect(csvPayload(row,cats).id).toBe(row.id); expect(csvPayload(row,cats).available).toBe(false); });
});
