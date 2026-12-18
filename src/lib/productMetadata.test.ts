import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { emptyMetadata, metadataPayload } from '../components/restaurant/ProductMetadataFields';
describe('Mart product metadata editing', () => {
 it('keeps optional fields empty rather than inventing values', () => { const value=metadataPayload({...emptyMetadata},20); assert.equal(value.mrp,null);assert.equal(value.stock,null);assert.equal(value.quantity,null); });
 it('requires MRP at least selling price', () => { assert.throws(()=>metadataPayload({...emptyMetadata,mrp:'19'},20)); assert.equal(metadataPayload({...emptyMetadata,mrp:'20'},20).mrp,20); });
 it('requires positive quantity and whole non-negative stock', () => { assert.throws(()=>metadataPayload({...emptyMetadata,quantity:'0'},20));assert.throws(()=>metadataPayload({...emptyMetadata,stock:'1.5'},20));assert.throws(()=>metadataPayload({...emptyMetadata,stock:'-1'},20));assert.equal(metadataPayload({...emptyMetadata,stock:'0',quantity:'0.5'},20).quantity,0.5); });
});
