import { useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { CSV_COLUMNS, CsvProduct, csvKey, csvPayload, csvText, downloadCsv, parseCatalogueCsv, validateCatalogueRows } from '@/lib/catalogueCsv';

export function BulkCsvImport({ restaurantId, categories }: { restaurantId: string; categories: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<CsvProduct[]>([]);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState('');
  const [previewPage, setPreviewPage] = useState(0);
  const [existing, setExisting] = useState<{ id?: string; name: string; sku?: string; barcode?: string }[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const lock = useRef(false);
  const queryClient = useQueryClient();
  const loadExisting = async () => {
    const all: typeof existing = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabase.from('menu_items').select('id,name,sku,barcode').eq('restaurant_id', restaurantId).order('id').range(offset, offset + 499);
      if (error) throw error;
      all.push(...data); if (data.length < 500) break;
    }
    return all;
  };
  const read = async (file: File) => {
    setReading(true); setError(''); setRows([]); setProgress(''); setPreviewPage(0);
    try {
      if (!/\.csv$/i.test(file.name)) throw new Error('Choose a CSV exported from Excel or Google Sheets.');
      if (file.size > 2 * 1024 * 1024) throw new Error('Choose a CSV smaller than 2 MB.');
      const parsed = parseCatalogueCsv(await file.text());
      const current = await loadExisting(); setExisting(current);
      setRows(validateCatalogueRows(parsed, categories, current));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not read the CSV. Check your connection and try again.'); }
    finally { setReading(false); }
  };
  const save = useMutation({ mutationFn: async () => {
    const current = await loadExisting();
    const checked = validateCatalogueRows(rows.filter(r => r.status !== 'imported'), categories, current);
    let next = rows.map(row => checked.find(c => c.id === row.id) || row);
    setRows(next);
    const valid = checked.filter(row => !row.errors.length);
    for (let offset = 0; offset < valid.length; offset += 25) {
      setProgress(`Importing ${offset + 1}–${Math.min(offset + 25, valid.length)} of ${valid.length}`);
      const batch = valid.slice(offset, offset + 25);
      const { data, error } = await supabase.rpc('import_catalogue_csv', { _restaurant_id: restaurantId, _rows: batch.map(row => csvPayload(row, categories)) });
      if (error) throw new Error('This batch could not be confirmed. Completed batches remain saved. Retry safely; products are never overwritten.');
      const results = data as unknown as { id: string; status: 'imported' | 'error'; message: string }[];
      next = next.map(row => { const result = results.find(r => r.id === row.id); return result ? { ...row, status: result.status, message: result.message } : row; });
      setRows(next);
    }
    setProgress('Import finished. Check the results below.');
  }, onError: e => setError(e.message), onSettled: () => {
    void queryClient.invalidateQueries({ queryKey: ['my-menu-items', restaurantId] });
    void queryClient.invalidateQueries({ queryKey: ['menu-items', restaurantId] });
  } });
  const confirm = async () => { if (lock.current) return; lock.current = true; setError(''); try { await save.mutateAsync(); } catch { /* retain preview */ } finally { lock.current = false; } };
  const invalid = rows.filter(r => r.errors.length || r.status === 'error');
  const valid = rows.filter(r => !r.errors.length && r.status !== 'imported');
  const imported = rows.filter(r => r.status === 'imported').length;
  const report = (errorsOnly: boolean) => downloadCsv(csvText([['row', ...CSV_COLUMNS, 'status', 'errors / result'], ...(errorsOnly ? invalid : rows).map(r => [String(r.line), ...CSV_COLUMNS.map(c => r.values[csvKey(c)] || ''), r.status || (r.errors.length ? 'invalid' : 'ready'), [...r.errors, r.message || ''].filter(Boolean).join('; ')])]), errorsOnly ? 'munchii-import-errors.csv' : 'munchii-import-results.csv');
  return <>
    <Button variant="outline" onClick={() => downloadCsv(csvText([CSV_COLUMNS]), 'munchii-products-template.csv')}>Download CSV Template</Button>
    <Button variant="outline" onClick={() => { setOpen(true); setRows([]); setError(''); setProgress(''); }}>Bulk Upload CSV</Button>
    <Dialog open={open} onOpenChange={value => { if (!save.isPending && !reading) setOpen(value); }}>
      <DialogContent className="restaurant-theme max-w-5xl max-h-[90dvh] overflow-y-auto" onInteractOutside={e => e.preventDefault()}>
        <DialogHeader><DialogTitle>Bulk Upload CSV</DialogTitle><DialogDescription>CSV from Excel or Google Sheets · up to 1,000 rows / 2 MB. Required: product name, existing category and selling price. No existing products are overwritten.</DialogDescription></DialogHeader>
        <p className="text-xs text-muted-foreground">Categories: {categories.map(c => c.name).join(', ') || 'Create a category before importing'}. Availability accepts yes/no or true/false; blank means unavailable. Missing images or zero stock keep products unavailable. Stock is catalogue information, not automatic order inventory.</p>
        <input type="file" accept=".csv,text/csv" aria-label="Product CSV" ref={input} className="hidden" onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void read(file); }} />
        <Button variant="outline" disabled={reading || save.isPending} onClick={() => input.current?.click()}>{reading ? 'Reading CSV…' : 'Choose CSV'}</Button>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {rows.length > 0 && <>
          <p role="status" className="text-sm">{rows.length} products · {valid.length} ready · {invalid.length} with errors · {imported} imported</p>
          <p className="text-xs text-muted-foreground">Edit cells to correct errors before confirmation. Invalid rows are skipped.</p>
          <div className="overflow-auto max-h-[45dvh] border rounded-lg"><table className="text-xs min-w-[1800px] w-full"><thead><tr><th className="p-2 text-left">Row</th>{CSV_COLUMNS.map(c => <th className="p-2 text-left" key={c}>{c}</th>)}<th className="p-2 text-left min-w-60">Errors / result</th></tr></thead><tbody>{rows.slice(previewPage * 25, previewPage * 25 + 25).map(row => <tr key={row.id} className={row.errors.length || row.status === 'error' ? 'bg-destructive/10' : ''}><td className="p-2">{row.line}</td>{CSV_COLUMNS.map(c => <td className="p-1" key={c}><Input className="h-8 text-xs min-w-28" aria-label={`${c} row ${row.line}`} disabled={save.isPending || row.status === 'imported'} value={row.values[csvKey(c)] || ''} onChange={e => setRows(previous => validateCatalogueRows(previous.map(r => r.id === row.id ? { ...r, values: { ...r.values, [csvKey(c)]: e.target.value }, status: undefined, message: undefined } : r), categories, existing))} /></td>)}<td className="p-2">{[...row.errors, row.message || ''].filter(Boolean).join('; ') || 'Ready'}</td></tr>)}</tbody></table></div>
          {rows.length > 25 && <div className="flex items-center gap-2 text-xs"><Button variant="outline" size="sm" disabled={save.isPending || previewPage === 0} onClick={() => setPreviewPage(p => p - 1)}>Previous rows</Button><span>Page {previewPage + 1} of {Math.ceil(rows.length / 25)}</span><Button variant="outline" size="sm" disabled={save.isPending || (previewPage + 1) * 25 >= rows.length} onClick={() => setPreviewPage(p => p + 1)}>Next rows</Button></div>}
          {progress && <p role="status" className="text-sm">{progress}</p>}
          <div className="flex flex-wrap gap-2"><Button disabled={save.isPending || !valid.length} onClick={() => void confirm()}>{save.isPending ? 'Importing…' : `Import ${valid.length} valid products`}</Button><Button variant="outline" disabled={!invalid.length || save.isPending} onClick={() => report(true)}>Download Error Report</Button><Button variant="outline" disabled={save.isPending} onClick={() => report(false)}>Download Import Results</Button></div>
        </>}
      </DialogContent>
    </Dialog>
  </>;
}
