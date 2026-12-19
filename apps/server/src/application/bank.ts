// SPDX-License-Identifier: GPL-3.0-or-later
// Đối soát ngân hàng: nhận webhook biến động số dư từ SePay/Casso, khớp với đơn tạm
// theo mã nội dung chuyển khoản "TT <transfer_ref>" + số tiền. Không tự chốt đơn ở server:
// màn thanh toán hỏi trạng thái và tự hoàn tất khi tiền vào đủ (thu ngân vẫn nhìn thấy).
import type { AppContext } from '../core/context.ts';
import { uuidv7 } from '../core/ids.ts';
import type { Row } from '../db/database.ts';
import { getDraft } from './sales.ts';

export interface BankTxInput {
  provider: 'sepay' | 'casso' | 'simulate';
  providerTxId: string;
  amountMinor: number;
  content: string;
  referenceCode?: string | null;
  accountNumber?: string | null;
  raw: unknown;
}

const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Tìm mã đơn trong nội dung chuyển khoản: "TT ABC12345" (ngân hàng hay bỏ dấu cách). */
export function findTransferRef(ctx: AppContext, content: string): Row | null {
  const hay = norm(content);
  const drafts = ctx.db.all<Row>(
    "SELECT id, transfer_ref, status FROM draft_orders WHERE store_id = ? ORDER BY created_at DESC LIMIT 200",
    ctx.storeId(),
  );
  for (const d of drafts) {
    const ref = norm(String(d.transfer_ref));
    if (ref && (hay.includes('TT' + ref) || hay.includes(ref))) return d;
  }
  return null;
}

export function recordBankTx(ctx: AppContext, input: BankTxInput): { status: string; draftId: string | null; amountMinor: number } {
  const existing = ctx.db.get<Row>('SELECT * FROM bank_transactions WHERE provider = ? AND provider_tx_id = ?', input.provider, input.providerTxId);
  if (existing) return { status: 'duplicate', draftId: existing.draft_id ?? null, amountMinor: existing.amount_minor };

  const draft = input.amountMinor > 0 ? findTransferRef(ctx, input.content) : null;
  let status = 'unmatched';
  let saleId: string | null = null;
  if (draft) {
    const sale = ctx.db.get<Row>('SELECT id, total_minor FROM sales WHERE draft_order_id = ?', draft.id);
    if (sale) {
      saleId = sale.id;
      status = input.amountMinor <= sale.total_minor ? 'matched_sale' : 'amount_mismatch';
    } else if (draft.status === 'open') {
      const total = getDraft(ctx, draft.id).totals.totalMinor;
      status = input.amountMinor <= total ? 'matched' : 'amount_mismatch';
    } else {
      status = 'unmatched';
    }
  }
  ctx.db.run(
    `INSERT INTO bank_transactions(id, store_id, provider, provider_tx_id, amount_minor, content, reference_code, account_number, status, draft_id, sale_id, raw_json, received_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    uuidv7(ctx.now()), ctx.storeId(), input.provider, input.providerTxId, input.amountMinor, input.content,
    input.referenceCode ?? null, input.accountNumber ?? null, status, draft?.id ?? null, saleId,
    JSON.stringify(input.raw ?? {}).slice(0, 8000), ctx.now(),
  );
  ctx.audit(null, 'bank.webhook', 'bank_transaction', input.providerTxId, { provider: input.provider, amountMinor: input.amountMinor, status, draftId: draft?.id ?? null });
  return { status, draftId: draft?.id ?? null, amountMinor: input.amountMinor };
}

/** Chuẩn hóa payload SePay. Trả null nếu không phải tiền vào. */
export function parseSepay(body: any): BankTxInput | null {
  if (!body || typeof body !== 'object') return null;
  if (body.transferType && body.transferType !== 'in') return null;
  const amount = Number(body.transferAmount ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return {
    provider: 'sepay',
    providerTxId: String(body.id ?? body.referenceCode ?? ''),
    amountMinor: Math.round(amount),
    content: String(body.content ?? body.description ?? ''),
    referenceCode: body.referenceCode ? String(body.referenceCode) : null,
    accountNumber: body.accountNumber ? String(body.accountNumber) : null,
    raw: body,
  };
}

/** Chuẩn hóa payload Casso: { error: 0, data: [ { id/tid, amount, description, ... } ] }. */
export function parseCasso(body: any): BankTxInput[] {
  const list = Array.isArray(body?.data) ? body.data : body?.data ? [body.data] : [];
  const out: BankTxInput[] = [];
  for (const t of list) {
    const amount = Number(t?.amount ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) continue; // chỉ tiền vào
    out.push({
      provider: 'casso',
      providerTxId: String(t.id ?? t.tid ?? ''),
      amountMinor: Math.round(amount),
      content: String(t.description ?? ''),
      referenceCode: t.tid ? String(t.tid) : null,
      accountNumber: t.bankSubAccId ? String(t.bankSubAccId) : t.accountNumber ? String(t.accountNumber) : null,
      raw: t,
    });
  }
  return out;
}

export function draftBankStatus(ctx: AppContext, draftId: string) {
  const rows = ctx.db.all<Row>(
    "SELECT amount_minor, status, provider, reference_code, received_at FROM bank_transactions WHERE draft_id = ? AND status IN ('matched','matched_sale') ORDER BY received_at",
    draftId,
  );
  const receivedMinor = rows.reduce((s, r) => s + r.amount_minor, 0);
  return {
    receivedMinor,
    transactions: rows.map((r) => ({ amountMinor: r.amount_minor, provider: r.provider, referenceCode: r.reference_code, receivedAt: r.received_at })),
  };
}

export function listBankTransactions(ctx: AppContext, limit = 50) {
  return ctx.db
    .all<Row>('SELECT * FROM bank_transactions WHERE store_id = ? ORDER BY received_at DESC LIMIT ?', ctx.storeId(), limit)
    .map((r) => ({
      id: r.id, provider: r.provider, providerTxId: r.provider_tx_id, amountMinor: r.amount_minor,
      content: r.content, referenceCode: r.reference_code, status: r.status,
      draftId: r.draft_id, saleId: r.sale_id, receivedAt: r.received_at,
    }));
}

/** Giả lập tiền vào cho một đơn tạm (chỉ khi đã đăng nhập quản trị) để thử đối soát. */
export function simulateBankTx(ctx: AppContext, draftId: string, amountMinor?: number) {
  const draft = getDraft(ctx, draftId);
  const amount = amountMinor && amountMinor > 0 ? amountMinor : draft.totals.totalMinor;
  return recordBankTx(ctx, {
    provider: 'simulate',
    providerTxId: 'SIM-' + uuidv7(ctx.now()),
    amountMinor: amount,
    content: `TT ${draft.transferRef}`,
    referenceCode: 'SIMULATED',
    raw: { simulate: true, draftId },
  });
}
