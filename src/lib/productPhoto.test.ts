import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { centeredProductRect, imageMagicType } from './productPhoto';
describe('product image processing', () => {
 it('centres tall and wide packaging without stretching and keeps 80px padding', () => { assert.deepEqual(centeredProductRect(100,200),{x:240,y:80,width:320,height:640}); assert.deepEqual(centeredProductRect(200,100),{x:80,y:240,width:640,height:320}); });
 it('rejects an empty product', () => assert.throws(() => centeredProductRect(0,10)));
 it('verifies AVIF and WebP bytes rather than trusting an extension', () => { assert.equal(imageMagicType(new TextEncoder().encode('RIFFxxxxWEBP')),'image/webp'); assert.equal(imageMagicType(new TextEncoder().encode('xxxxftypavif')),'image/avif'); assert.equal(imageMagicType(new TextEncoder().encode('not an image')),null); });
});
