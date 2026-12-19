// SPDX-License-Identifier: GPL-3.0-or-later
import type { Actor, AppContext } from '../core/context.ts';
import { badRequest } from '../core/errors.ts';
import { businessDate } from '@pos/shared';
import { balances } from './inventory.ts';

/** Gửi toàn bộ tồn kho lên Google Sheet qua Apps Script Web App do cửa hàng cấu hình. */
export async function syncInventoryToGoogleSheet(ctx: AppContext, actor: Actor | null) {
  const url = ctx.getSetting<string | null>('googleSheetWebhookUrl', null)?.trim();
  const secret = ctx.getSetting<string | null>('googleSheetSecret', null)?.trim() || '';
  if (!url) throw badRequest('Chưa cấu hình Google Sheet. Vào Cài đặt, dán địa chỉ Apps Script rồi lưu trước.');
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw badRequest('Địa chỉ Google Sheet Apps Script không hợp lệ.'); }
  if (parsed.protocol !== 'https:' || !/(^|\.)google\.com$/.test(parsed.hostname))
    throw badRequest('Chỉ nhận địa chỉ Apps Script của Google (script.google.com).');
  const data = balances(ctx, {});
  const today = businessDate(ctx.now(), ctx.tz());
  const rep = ctx.db.get<{ orders: number; revenue: number; paid: number; cogs: number }>(
    `SELECT COUNT(*) AS orders, COALESCE(SUM(total_minor),0) AS revenue,
            COALESCE(SUM(paid_minor),0) AS paid, COALESCE(SUM(cogs_minor),0) AS cogs
     FROM sales WHERE store_id = ? AND business_date = ? AND status = 'completed'`,
    ctx.storeId(), today,
  )!;
  const payRows = ctx.db.all<{ method: string; amount: number }>(
    `SELECT p.method AS method, COALESCE(SUM(p.amount_minor),0) AS amount
     FROM payments p JOIN sales s ON s.id = p.sale_id
     WHERE s.store_id = ? AND s.business_date = ? AND s.status = 'completed' AND p.kind = 'payment'
     GROUP BY p.method`,
    ctx.storeId(), today,
  );
  const pay = (m: string) => payRows.find((x) => x.method === m)?.amount ?? 0;
  const payload = {
    secret,
    app: 'Ryo House POS',
    version: ctx.opts.version,
    syncedAt: new Date().toISOString(),
    store: ctx.db.get<{ name: string }>('SELECT name FROM stores WHERE id = ?', ctx.storeId())?.name ?? '',
    totalValue: data.totalValueMinor,
    report: {
      date: today, orders: rep.orders, revenue: rep.revenue, paid: rep.paid,
      grossProfit: rep.revenue - rep.cogs, cash: pay('cash'),
      bankTransfer: pay('bank_transfer'), card: pay('card'),
      inventoryValue: data.totalValueMinor, itemCount: data.items.length,
    },
    items: data.items.map((i) => ({
      sku: i.sku, name: i.name, category: i.categoryName ?? '', unit: i.unitName,
      qty: i.qtyMilli / 1000, avgCost: i.avgCostMinor, value: i.valueMinor,
      lastMovementAt: i.lastMovementAt ? new Date(i.lastMovementAt).toISOString() : '',
      active: i.active,
    })),
  };
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
      redirect: 'follow',
    });
  } catch (e) {
    throw badRequest(`Không gửi được lên Google Sheet (${(e as Error).message}). Kiểm tra mạng rồi bấm lại.`);
  }
  const text = await res.text().catch(() => '');
  if (!res.ok) throw badRequest(`Google Sheet trả lỗi HTTP ${res.status}. Kiểm tra lại Apps Script đã triển khai quyền truy cập chưa.`);
  let ok = true;
  try { const j = JSON.parse(text); if (j && j.ok === false) ok = false; } catch { /* Apps Script có thể trả text */ }
  if (!ok) throw badRequest('Google Sheet từ chối dữ liệu. Kiểm tra mã bí mật trong Cài đặt có khớp Apps Script không.');
  ctx.setSetting('googleSheetLastSyncAt', payload.syncedAt);
  ctx.audit(actor, 'inventory.google_sheet_sync', 'store', ctx.storeId(), { items: payload.items.length });
  return { ok: true, items: payload.items.length, totalValueMinor: data.totalValueMinor, syncedAt: payload.syncedAt };
}
