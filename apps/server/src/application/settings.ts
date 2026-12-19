// SPDX-License-Identifier: GPL-3.0-or-later
import { DEFAULT_DISCOUNT_LIMITS, type DiscountLimits, type StoreSettingsInput } from '@pos/shared';
import type { Row } from '../db/database.ts';
import type { Actor, AppContext } from '../core/context.ts';

export const DEFAULT_SETTINGS: Record<string, unknown> = {
  receiptFooter: 'Cảm ơn quý khách!',
  receiptTitle: 'HÓA ĐƠN BÁN HÀNG',
  receiptLogoSize: 120,
  receiptShowLogo: true,
  receiptShowAddress: true,
  receiptShowPhone: true,
  receiptShowInvoiceNo: true,
  receiptShowDateTime: true,
  receiptShowCashier: true,
  receiptShowCustomer: true,
  receiptLogo: null,
  paperWidth: '80',
  kioskPrinting: true,
  allowNegativeStock: false,
  bankBin: null,
  bankAccountNo: null,
  bankAccountName: null,
  showQrOnReceipt: false,
  backupExternalDir: null,
  backupPasswordEnabled: false,
  updateCheckEnabled: true,
  googleSheetWebhookUrl: null,
  googleSheetSecret: null,
  googleSheetLastSyncAt: null,
  googleSheetRealtime: false,
  googleSheetLastError: null,
  sessionIdleHours: 12,
  discountLimits: DEFAULT_DISCOUNT_LIMITS,
};

export function getStoreSettings(ctx: AppContext): StoreSettingsInput & { timezone: string } {
  const s = ctx.db.get<Row>('SELECT name, phone, address, tax_code, timezone FROM stores WHERE id = ?', ctx.storeId())!;
  const g = <T>(k: string) => ctx.getSetting<T>(k, DEFAULT_SETTINGS[k] as T);
  return {
    name: s.name,
    phone: s.phone,
    address: s.address,
    taxCode: s.tax_code,
    timezone: s.timezone,
    receiptFooter: g('receiptFooter'),
    receiptTitle: g('receiptTitle'),
    receiptLogoSize: g('receiptLogoSize'),
    receiptShowLogo: g('receiptShowLogo'),
    receiptShowAddress: g('receiptShowAddress'),
    receiptShowPhone: g('receiptShowPhone'),
    receiptShowInvoiceNo: g('receiptShowInvoiceNo'),
    receiptShowDateTime: g('receiptShowDateTime'),
    receiptShowCashier: g('receiptShowCashier'),
    receiptShowCustomer: g('receiptShowCustomer'),
    receiptLogo: g('receiptLogo'),
    paperWidth: g('paperWidth'),
    kioskPrinting: g('kioskPrinting'),
    allowNegativeStock: g('allowNegativeStock'),
    bankBin: g('bankBin'),
    bankAccountNo: g('bankAccountNo'),
    bankAccountName: g('bankAccountName'),
    showQrOnReceipt: g('showQrOnReceipt'),
    backupExternalDir: ctx.opts.server ? ctx.opts.server.externalBackupDir : g('backupExternalDir'),
    backupPasswordEnabled: g('backupPasswordEnabled'),
    updateCheckEnabled: g('updateCheckEnabled'),
    googleSheetWebhookUrl: g('googleSheetWebhookUrl'),
    googleSheetSecret: g('googleSheetSecret'),
    googleSheetRealtime: g('googleSheetRealtime'),
    sessionIdleHours: g('sessionIdleHours'),
  };
}

export function saveStoreSettings(ctx: AppContext, actor: Actor, input: StoreSettingsInput): void {
  ctx.db.tx(() => {
    ctx.db.run('UPDATE stores SET name = ?, phone = ?, address = ?, tax_code = ? WHERE id = ?', input.name, input.phone ?? null, input.address ?? null, input.taxCode ?? null, ctx.storeId());
    const { name: _n, phone: _p, address: _a, taxCode: _t, ...rest } = input;
    for (const [k, v] of Object.entries(rest)) {
      // Chế độ máy chủ: thư mục sao lưu ngoài do quản trị máy chủ cấu hình, không cho đổi từ trình duyệt
      // (tránh ghi file ra đường dẫn tùy ý trên máy chủ).
      if (k === 'backupExternalDir' && ctx.opts.server) continue;
      if (v !== undefined) ctx.setSetting(k, v);
    }
    const { receiptLogo: _logo, ...auditRest } = rest as Record<string, unknown>;
    ctx.audit(actor, 'settings.update', 'store', ctx.storeId(), { ...auditRest, receiptLogo: _logo ? 'đã đặt' : null });
  });
  ctx.invalidateStore();
}

export function getDiscountLimits(ctx: AppContext): DiscountLimits {
  return { ...DEFAULT_DISCOUNT_LIMITS, ...ctx.getSetting<DiscountLimits>('discountLimits', DEFAULT_DISCOUNT_LIMITS) };
}

export function saveDiscountLimits(ctx: AppContext, actor: Actor, limits: DiscountLimits): void {
  ctx.db.tx(() => {
    ctx.setSetting('discountLimits', limits);
    ctx.audit(actor, 'settings.discount_limits', 'store', ctx.storeId(), limits);
  });
}
