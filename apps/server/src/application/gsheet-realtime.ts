// SPDX-License-Identifier: GPL-3.0-or-later
// Cập nhật Google Sheet thời gian thực: sau mỗi giao dịch làm đổi tồn kho (bán, hủy đơn,
// nhập hàng, kiểm kê, điều chỉnh, trả hàng) tự đẩy tồn kho mới lên Sheet.
// Gom nhiều giao dịch liên tiếp thành một lần gửi (chờ 3 giây), lỗi mạng thì xếp hàng
// thử lại mỗi 60 giây, không chặn bán hàng.
import type { AppContext } from '../core/context.ts';

let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;
let pendingAgain = false;

export function scheduleGoogleSheetSync(ctx: AppContext): void {
  try {
    if (!ctx.getSetting<boolean>('googleSheetRealtime', false)) return;
    if (!ctx.getSetting<string | null>('googleSheetWebhookUrl', null)) return;
  } catch {
    return;
  }
  if (running) {
    pendingAgain = true;
    return;
  }
  if (timer) return; // đã có lịch gửi, lần gửi đó lấy số liệu mới nhất
  timer = setTimeout(() => {
    timer = null;
    void run(ctx);
  }, 3000);
  timer.unref?.();
}

async function run(ctx: AppContext): Promise<void> {
  if (running) {
    pendingAgain = true;
    return;
  }
  running = true;
  try {
    const { syncInventoryToGoogleSheet } = await import('./gsheet.ts');
    await syncInventoryToGoogleSheet(ctx, null);
    ctx.setSetting('googleSheetLastError', null);
  } catch (e) {
    ctx.setSetting('googleSheetLastError', (e as Error).message);
    // Thử lại sau 60 giây (mất mạng tạm thời không làm mất lượt cập nhật).
    if (!timer) {
      timer = setTimeout(() => {
        timer = null;
        void run(ctx);
      }, 60_000);
      timer.unref?.();
    }
  } finally {
    running = false;
    if (pendingAgain) {
      pendingAgain = false;
      scheduleGoogleSheetSync(ctx);
    }
  }
}
