import Papa from 'papaparse';

export const CSV_COLUMNS = ['product name', 'category', 'section', 'brand', 'description', 'selling price', 'MRP', 'unit', 'quantity', 'SKU', 'barcode', 'stock', 'availability', 'image URL'];
export interface CsvProduct { id: string; line: number; values: Record<string, string>; errors: string[]; status?: 'imported' | 'error'; message?: string }
export interface ExistingCsvProduct { id?: string; name: string; sku?: string | null; barcode?: string | null }
const normalize = (value: string) => value.trim().toLowerCase().replace(/[_-]/g, ' ').replace(/\s+/g, ' ');
export const csvKey = (value: string) => normalize(value).replace(/^optional /, '');
const truth = ['true', 'yes', '1', 'available'];
const falsity = ['false', 'no', '0', 'unavailable'];
export function csvAvailable(value: string) { return truth.includes(normalize(value)); }
export function parseCatalogueCsv(text: string): CsvProduct[] {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { skipEmptyLines: 'greedy' });
  if (parsed.errors.length) throw new Error(`CSV could not be read: ${parsed.errors[0].message}`);
  const [headers, ...data] = parsed.data;
  if (!headers || data.length === 0) throw new Error('The CSV needs a header and at least one product row.');
  if (data.length > 1000) throw new Error('Upload at most 1,000 products per CSV.');
  const keys = headers.map(csvKey);
  if (new Set(keys).size !== keys.length) throw new Error('The CSV has duplicate column headings.');
  for (const required of ['product name', 'category', 'selling price']) if (!keys.includes(required)) throw new Error(`Missing required column: ${required}`);
  return data.map((cells, index) => ({ id: crypto.randomUUID(), line: index + 2, values: Object.fromEntries(keys.map((key, i) => [key, (cells[i] || '').trim()])), errors: cells.length !== keys.length ? ['Column count differs from the header; check commas and quotes'] : [] }));
}
export function validateCatalogueRows(rows: CsvProduct[], categories: { id: string; name: string }[], existing: ExistingCsvProduct[]): CsvProduct[] {
  const counts = new Map<string, number>();
  for (const row of rows) for (const key of ['product name', 'sku', 'barcode']) { const value = normalize(row.values[key] || ''); if (value) counts.set(`${key}:${value}`, (counts.get(`${key}:${value}`) || 0) + 1); }
  return rows.map(row => {
    const errors = row.errors.filter(e => e.startsWith('Column count'));
    const v = row.values;
    if (!v['product name'] || v['product name'].length > 160) errors.push('Product name required (maximum 160 characters)');
    const matches = categories.filter(c => normalize(c.name) === normalize(v.category || ''));
    if (matches.length !== 1) errors.push('Category must match one existing outlet category');
    const decimal = /^\d+(\.\d{1,2})?$/;
    const price = Number(v['selling price']);
    if (!decimal.test(v['selling price'] || '') || price <= 0 || price > 10000000) errors.push('Selling price must be positive with at most 2 decimals');
    if (v.mrp && (!decimal.test(v.mrp) || Number(v.mrp) < price || Number(v.mrp) > 10000000)) errors.push('MRP must be at least selling price, with at most 2 decimals');
    if (v.quantity && (!/^\d+(\.\d+)?$/.test(v.quantity) || Number(v.quantity) <= 0 || Number(v.quantity) > 10000000 || !Number.isFinite(Number(v.quantity)))) errors.push('Quantity must be positive (maximum 10000000)');
    if (v.stock && (!/^\d+$/.test(v.stock) || Number(v.stock) > 2147483647)) errors.push('Stock must be a non-negative whole number');
    if (v.availability && !truth.includes(normalize(v.availability)) && !falsity.includes(normalize(v.availability))) errors.push('Availability must be yes/no or true/false');
    if (v['image url']) { try { const url = new URL(v['image url']); if (url.protocol !== 'https:' || url.username || url.password || v['image url'].length > 2048) throw new Error(); } catch { errors.push('Image URL must be a valid HTTPS URL'); } }
    for (const key of ['product name', 'sku', 'barcode']) {
      const value = normalize(v[key] || ''); if (!value) continue;
      if ((counts.get(`${key}:${value}`) || 0) > 1) errors.push(`Duplicate ${key} in CSV`);
      if (existing.some(item => item.id !== row.id && normalize((key === 'product name' ? item.name : item[key]) || '') === value)) errors.push(`Existing ${key}; product will not be overwritten`);
    }
    for (const [key, max] of [['section',120],['brand',120],['unit',40],['sku',120],['barcode',120],['description',5000]] as const) if ((v[key] || '').length > max) errors.push(`${key} exceeds ${max} characters`);
    return { ...row, errors };
  });
}
export function csvPayload(row: CsvProduct, categories: { id: string; name: string }[]) {
  const v = row.values;
  return { id: row.id, name: v['product name'], category_id: categories.find(c => normalize(c.name) === normalize(v.category))?.id,
    price: Number(v['selling price']), mrp: v.mrp ? Number(v.mrp) : null, quantity: v.quantity ? Number(v.quantity) : null,
    stock: v.stock ? Number(v.stock) : null, available: csvAvailable(v.availability || ''), image_url: v['image url'] || null,
    section: v.section || null, brand: v.brand || null, description: v.description || null, unit: v.unit || null, sku: v.sku || null, barcode: v.barcode || null };
}
export function csvText(data: string[][]) {
  // Neutralize spreadsheet formula injection in templates and downloadable reports.
  return '\uFEFF' + Papa.unparse(data.map(row => row.map(cell => /^[\s]*[=+\-@]/.test(cell) ? `'${cell}` : cell)), { newline: '\r\n' });
}
export function downloadCsv(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
