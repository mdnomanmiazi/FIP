import * as XLSX from 'xlsx';
import { supabase } from './supabase';
import { fmtDateTime } from './util';

async function fetchIn(table, ids, select = '*') {
  const out = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase.from(table).select(select).in('shop_id', ids.slice(i, i + 100));
    if (error) throw error;
    out.push(...data);
  }
  return out;
}
const yn = (b) => (b ? 'Yes' : 'No');
const stamp = () => new Date().toISOString().slice(0, 10);

function orderRows(orders, shopOf) {
  const rows = [];
  for (const o of orders) {
    const s = shopOf(o);
    const base = { 'Order ID': o.id.slice(0, 8), Shop: s?.name, Phone: s?.phone, District: s?.district, Status: o.status, Created: fmtDateTime(o.created_at) };
    const items = o.order_items?.length ? o.order_items : [{}];
    items.forEach((it, i) =>
      rows.push({
        ...base, 'Part No': it.part_no, 'Part Name': it.name, Description: it.description, Qty: it.qty, 'Our Price': it.price,
        'Line Total': it.qty != null ? it.qty * it.price : undefined, 'Order Total': i === 0 ? o.total : undefined, Notes: i === 0 ? o.notes : undefined,
      }),
    );
  }
  return rows;
}

export async function exportShops(shops) {
  const ids = shops.map((s) => s.id);
  const by = Object.fromEntries(shops.map((s) => [s.id, s]));
  const [benches, vehicles, products, parts, orders] = await Promise.all([
    fetchIn('test_benches', ids), fetchIn('shop_vehicles', ids), fetchIn('shop_items', ids),
    fetchIn('required_parts', ids), fetchIn('orders', ids, '*, order_items(*)'),
  ]);
  const who = (r) => ({ Shop: by[r.shop_id]?.name, Phone: by[r.shop_id]?.phone });
  const wb = XLSX.utils.book_new();
  const add = (name, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{}]), name);

  add('Shops', shops.map((s) => ({
    Shop: s.name, Owner: s.owner_name, Phone: s.phone, WhatsApp: s.whatsapp, Division: s.division, District: s.district, Upazila: s.upazila,
    Address: s.address, Latitude: s.lat, Longitude: s.lng, 'Visited At': fmtDateTime(s.visited_at),
    'Works on other types': yn(s.works_other), 'Other type': s.other_type === 'Other' ? s.other_type_text : s.other_type, Status: s.status,
  })));
  add('Test Benches', benches.map((r) => ({ ...who(r), 'Bench Name': r.name, Model: r.model })));
  add('Vehicles', vehicles.map((r) => ({ ...who(r), 'Vehicle Type': r.vehicle_type, 'Model No': r.model_no })));
  add('Product Pricing', products.map((r) => ({
    ...who(r), 'Working Type': r.working_type === 'diesel' ? 'Diesel pump' : by[r.shop_id]?.other_type || 'Other',
    Origin: r.origin === 'china' ? 'China' : 'Standard', Category: r.category, Type: r.sub_type, 'Part Number': r.part_number, 'OEM Number': r.oem_number,
    'Stamping Number': r.stamping_number, Brand: r.brand, Name: r.name, Description: r.description, 'Vehicle Models': r.vehicle_models,
    'Related Plunger/DV': r.related_part, 'Kit Used In': (r.kit_used_in || []).join(', '), 'Buy Price': r.buy_price,
    'Supplier Shop': r.supplier_shop, 'Supplier Person': r.supplier_person, 'Supplier Phone': r.supplier_phone,
    'Will Buy If Price Met': yn(r.will_buy), 'Asking Price': r.asking_price, Movement: r.movement, 'Sales / Month': r.monthly_sales, Notes: r.notes,
  })));
  add('Required Parts', parts.map((r) => ({ ...who(r), 'Part No': r.part_no, 'Part Name': r.name, Description: r.description, Qty: r.qty, 'Target Price': r.target_price })));
  add('Orders', orderRows(orders, (o) => by[o.shop_id]));
  XLSX.writeFile(wb, `shops-${stamp()}.xlsx`);
}

export function exportOrders(orders) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(orderRows(orders, (o) => o.shops)), 'Orders');
  XLSX.writeFile(wb, `orders-${stamp()}.xlsx`);
}

export function exportMatrix(rows) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.map((r) => ({
    'Part Number': r.part_number, Name: r.name, Brand: r.brand, Category: r.category, 'Shops Dealing': r.shops_count, 'Entries': r.entries,
    'Shops Will Buy If Price Met': r.will_buy_shops, 'Marked Fast': r.fast_count, 'Marked Slow': r.slow_count,
    'Monthly Sales (sum)': r.monthly_sales_total, 'Avg Buy Price': r.avg_buy_price, 'Avg Asking Price': r.avg_asking_price, 'Shops Requiring': r.required_shops,
  }))), 'Demand Matrix');
  XLSX.writeFile(wb, `part-matrix-${stamp()}.xlsx`);
}
