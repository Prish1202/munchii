import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { parseCatalogueCsv, validateCatalogueRows, csvText, csvPayload } from './catalogueCsv';
const cats = [{id:'cat',name:'Snacks'}];
const read = (text: string) => validateCatalogueRows(parseCatalogueCsv(text), cats, []);
describe('Mart CSV import', () => {
 it('reads quoted commas, newlines, Unicode and Excel BOM', () => { const rows = read('\uFEFFproduct name,category,selling price,description\r\n"चिप्स, Salt",Snacks,20,"one\npack"'); assert.deepEqual(rows[0].errors,[]); assert.equal(rows[0].values.description,'one\npack'); });
 it('accepts semicolon-delimited Sheets exports', () => assert.deepEqual(read('product name;category;selling price\nMilk;Snacks;20')[0].errors,[]));
 it('requires headers and rejects malformed quotes', () => { assert.throws(() => parseCatalogueCsv('name,price\na,2'),/Missing required/); assert.throws(() => parseCatalogueCsv('product name,category,selling price\n"Bad,Snacks,3')); });
 it('flags invalid prices, categories, MRP, quantity, stock and availability', () => { const row = read('product name,category,selling price,MRP,quantity,stock,availability\nTea,Other,-2,-4,0,-1,maybe')[0]; assert.ok(row.errors.length >= 6); });
 it('flags both duplicate rows and existing SKU/barcode without overwrites', () => { const rows = parseCatalogueCsv('product name,category,selling price,SKU,barcode\nTea,Snacks,20,ONE,123\nTea,Snacks,20,TWO,456'); const checked = validateCatalogueRows(rows,cats,[{name:'Coffee',sku:'one',barcode:'456'}]); assert.match(checked[0].errors.join(),/Existing sku/); assert.match(checked[1].errors.join(),/Existing barcode/); assert.ok(checked.every(r => r.errors.some(e => e.includes('Duplicate')))); });
 it('rejects unsafe image URLs and preserves barcode leading zeros', () => { const row = read('product name,category,selling price,barcode,image URL\nTea,Snacks,20,00123,javascript:alert(1)')[0]; assert.match(row.errors.join(),/HTTPS/); assert.equal(csvPayload(row,cats).barcode,'00123'); });
 it('neutralizes formulas and quotes reports safely', () => assert.ok(csvText([['=WEBSERVICE("bad")','Tea,pack']]).includes("'=WEBSERVICE")));
 it('keeps retry IDs stable and availability off by default', () => { const row = read('product name,category,selling price\nTea,Snacks,20')[0]; assert.equal(csvPayload(row,cats).id,row.id); assert.equal(csvPayload(row,cats).available,false); });
 it('does not treat the same confirmed import ID as a conflicting existing product', () => { const row = read('product name,category,selling price\nTea,Snacks,20')[0]; assert.deepEqual(validateCatalogueRows([row],cats,[{id:row.id,name:'Tea'}])[0].errors,[]); });
});
