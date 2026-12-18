import { describe, expect, it } from 'bun:test';
import { centeredProductRect, imageMagicType } from './productPhoto';
describe('product image processing', () => {
 it('centres tall and wide packaging without stretching and keeps 80px padding', () => { const tall=centeredProductRect(100,200); expect(tall).toEqual({x:240,y:80,width:320,height:640}); const wide=centeredProductRect(200,100); expect(wide).toEqual({x:80,y:240,width:640,height:320}); });
 it('rejects an empty product', () => expect(() => centeredProductRect(0,10)).toThrow());
 it('verifies AVIF and WebP bytes rather than trusting an extension', () => { expect(imageMagicType(new TextEncoder().encode('RIFFxxxxWEBP'))).toBe('image/webp'); expect(imageMagicType(new TextEncoder().encode('xxxxftypavif'))).toBe('image/avif'); expect(imageMagicType(new TextEncoder().encode('not an image'))).toBeNull(); });
});
