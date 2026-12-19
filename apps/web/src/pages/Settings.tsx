// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { VN_BANKS, type DiscountLimits } from '@pos/shared';
import { api, errMsg } from '../lib/api.ts';
import { money } from '../lib/format.ts';
import { toast, useApp } from '../lib/store.ts';
import { t } from '../lib/i18n.ts';
import { QrImage } from '../components/QrImage.tsx';
import { ChangePassword } from './Users.tsx';
import { Alert, Button, Card, Checkbox, Field, Input, MoneyInput, PageHeader, Select, Textarea } from '../components/ui.tsx';
import { Appearance } from '../components/Appearance.tsx';

export default function Settings() {
  const can = useApp((s) => s.can);
  const qc = useQueryClient();
  const s = useQuery({ queryKey: ['settings'], queryFn: () => api.get<any>('/settings') });
  const [f, setF] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (s.data) setF(s.data);
  }, [s.data]);
  const admin = can('settings.manage');
  if (!admin)
    return (
      <div className="space-y-4">
        <PageHeader title={t('Cài đặt')} />
        <Appearance />
        <ChangePassword />
      </div>
    );
  if (!f) return null;
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    try {
      const body = { ...f, bankBin: f.bankBin || null, bankAccountNo: f.bankAccountNo?.trim() || null, sessionIdleHours: Number(f.sessionIdleHours) || 12 };
      delete body.timezone;
      await api.put('/settings', body);
      toast(t('Đã lưu cài đặt. Thay đổi về in im lặng có hiệu lực khi mở lại ứng dụng.'));
      void qc.invalidateQueries({ queryKey: ['settings'] });
    } catch (e) {
      toast(errMsg(e), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <PageHeader
        title={t('Cài đặt')}
        actions={
          <Button onClick={() => void save()} loading={busy}>
            {t('Lưu cài đặt')}
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-2">
        <Appearance />
        <Card title={t('Thông tin cửa hàng (in trên hóa đơn)')}>
          <div className="space-y-3">
            <Field label={t('Tên cửa hàng')}>
              <Input value={f.name} onChange={set('name')} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('Số điện thoại')}>
                <Input value={f.phone ?? ''} onChange={set('phone')} />
              </Field>
              <Field label={t('Mã số thuế')}>
                <Input value={f.taxCode ?? ''} onChange={set('taxCode')} />
              </Field>
            </div>
            <Field label={t('Địa chỉ')}>
              <Input value={f.address ?? ''} onChange={set('address')} />
            </Field>
            <Field label={t('Lời chào cuối hóa đơn')}>
              <Textarea rows={2} value={f.receiptFooter ?? ''} onChange={set('receiptFooter')} />
            </Field>
            <div className="text-xs text-slate-500">{t('Múi giờ cửa hàng: {tz} (lấy theo máy tính lúc thiết lập).', { tz: f.timezone })}</div>
          </div>
        </Card>
        <Card title={t('In hóa đơn')}>
          <div className="space-y-3">
            <Field label={t('Khổ giấy hóa đơn')}>
              <Select value={f.paperWidth} onChange={set('paperWidth')}>
                <option value="80">80 mm</option>
                <option value="58">58 mm</option>
              </Select>
            </Field>
            <Checkbox checked={f.kioskPrinting} onChange={(v) => setF({ ...f, kioskPrinting: v })} label={t('In im lặng ra máy in mặc định (không hiện hộp thoại in)')} />
            <Alert kind="info">
              {t('In im lặng dùng máy in')} <b>{t('mặc định của Windows')}</b>. {t('Hãy đặt máy in hóa đơn làm mặc định. Tem mã vạch luôn mở trong trình duyệt riêng để chọn máy in tem. Cần mở lại ứng dụng sau khi đổi.')}
            </Alert>
            <Checkbox checked={f.showQrOnReceipt} onChange={(v) => setF({ ...f, showQrOnReceipt: v })} label={t('In mã VietQR trên hóa đơn (để khách chuyển khoản)')} />
          </div>
        </Card>
        <Card title={t('Mẫu hóa đơn')}>
          <div className="space-y-3">
            <div className="text-xs text-slate-500">{t('Chèn logo của quán lên đầu hóa đơn in. Nên dùng ảnh PNG nền trong suốt hoặc nền trắng, logo đen rõ nét vì máy in nhiệt chỉ in đen trắng.')}</div>
            <Field label={t('Logo hóa đơn')}>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="block w-full text-sm"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const img = new Image();
                  img.onload = () => {
                    const scale = Math.min(1, 600 / img.width);
                    const canvas = document.createElement('canvas');
                    canvas.width = Math.round(img.width * scale);
                    canvas.height = Math.round(img.height * scale);
                    const g = canvas.getContext('2d')!;
                    g.fillStyle = '#fff';
                    g.fillRect(0, 0, canvas.width, canvas.height);
                    g.drawImage(img, 0, 0, canvas.width, canvas.height);
                    setF({ ...f, receiptLogo: canvas.toDataURL('image/png') });
                    URL.revokeObjectURL(img.src);
                  };
                  img.src = URL.createObjectURL(file);
                }}
              />
            </Field>
            {f.receiptLogo && (
              <Button variant="ghost" onClick={() => setF({ ...f, receiptLogo: null })}>{t('Bỏ logo')}</Button>
            )}
            <Field label={t('Tiêu đề hóa đơn')}>
              <Input value={f.receiptTitle ?? ''} onChange={set('receiptTitle')} placeholder={t('HÓA ĐƠN BÁN HÀNG')} />
            </Field>
            <Field label={t('Kích thước logo (px)')}>
              <input type="range" min={50} max={220} value={f.receiptLogoSize ?? 120} onChange={(e) => setF({ ...f, receiptLogoSize: Number(e.target.value) })} className="w-full" />
              <div className="text-xs text-slate-500">{f.receiptLogoSize ?? 120}px</div>
            </Field>
            <div className="grid gap-2 sm:grid-cols-2">
              <Checkbox checked={f.receiptShowLogo !== false} onChange={(v) => setF({ ...f, receiptShowLogo: v })} label={t('Hiện logo')} />
              <Checkbox checked={f.receiptShowAddress !== false} onChange={(v) => setF({ ...f, receiptShowAddress: v })} label={t('Hiện địa chỉ')} />
              <Checkbox checked={f.receiptShowPhone !== false} onChange={(v) => setF({ ...f, receiptShowPhone: v })} label={t('Hiện số điện thoại')} />
              <Checkbox checked={f.receiptShowInvoiceNo !== false} onChange={(v) => setF({ ...f, receiptShowInvoiceNo: v })} label={t('Hiện số hóa đơn')} />
              <Checkbox checked={f.receiptShowDateTime !== false} onChange={(v) => setF({ ...f, receiptShowDateTime: v })} label={t('Hiện ngày giờ')} />
              <Checkbox checked={f.receiptShowCashier !== false} onChange={(v) => setF({ ...f, receiptShowCashier: v })} label={t('Hiện thu ngân')} />
              <Checkbox checked={f.receiptShowCustomer !== false} onChange={(v) => setF({ ...f, receiptShowCustomer: v })} label={t('Hiện khách hàng')} />
              <Checkbox checked={f.showQrOnReceipt} onChange={(v) => setF({ ...f, showQrOnReceipt: v })} label={t('Hiện mã VietQR thanh toán')} />
            </div>
            <div className="mx-auto w-56 rounded border bg-white p-3 text-center text-xs text-slate-800 shadow-sm">
              {f.receiptShowLogo !== false && f.receiptLogo && <img src={f.receiptLogo} alt="" className="mx-auto mb-1 object-contain" style={{ width: `${f.receiptLogoSize ?? 120}px`, maxWidth: '90%' }} />}
              <div className="text-sm font-bold">{f.name}</div>
              {f.receiptShowAddress !== false && f.address && <div>{f.address}</div>}
              {f.receiptShowPhone !== false && f.phone && <div>{t('ĐT: {phone}', { phone: f.phone })}</div>}
              <div className="my-1 border-t border-dashed" />
              <div className="font-bold">{f.receiptTitle || t('HÓA ĐƠN BÁN HÀNG')}</div>
              <div className="flex justify-between"><span>{t('Mặt hàng mẫu')} x1</span><span>50.000 đ</span></div>
              <div className="flex justify-between font-bold"><span>{t('TỔNG CỘNG')}</span><span>50.000 đ</span></div>
              <div className="my-1 border-t border-dashed" />
              <div>{f.receiptFooter}</div>
            </div>
            <div className="text-xs text-slate-500">{t('Xem trước mẫu hóa đơn. Bấm Lưu cài đặt ở trên để áp dụng khi in.')}</div>
          </div>
        </Card>
        <Card title={t('Tài khoản nhận chuyển khoản (VietQR)')}>
          <div className="space-y-3">
            <Field label={t('Ngân hàng')}>
              <Select value={f.bankBin ?? ''} onChange={set('bankBin')}>
                <option value="">{t('— Chưa cấu hình —')}</option>
                {VN_BANKS.map((b) => (
                  <option key={b.bin} value={b.bin}>
                    {b.name} ({b.bin})
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('Số tài khoản')}>
                <Input value={f.bankAccountNo ?? ''} onChange={set('bankAccountNo')} />
              </Field>
              <Field label={t('Tên chủ tài khoản')}>
                <Input value={f.bankAccountName ?? ''} onChange={(e) => setF({ ...f, bankAccountName: e.target.value.toUpperCase() })} />
              </Field>
            </div>
            {f.bankBin && f.bankAccountNo && <VietQrTest />}
            <div className="text-xs text-slate-500">{t('Mã QR chứa thông tin tài khoản, số tiền và mã đơn. Nối SePay/Casso ở mục Đối soát ngân hàng bên dưới để phần mềm tự báo tiền đã về.')}</div>
          </div>
        </Card>
        <Card title={t('Đối soát ngân hàng tự động (SePay/Casso)')}>
          <BankReconciliation />
        </Card>
        <Card title={t('Bán hàng & bảo mật')}>
          <div className="space-y-3">
            <Checkbox checked={f.allowNegativeStock} onChange={(v) => setF({ ...f, allowNegativeStock: v })} label={t('Cho phép bán khi tồn kho không đủ (tồn âm)')} />
            <Field label={t('Tự đăng xuất sau (giờ không thao tác)')}>
              <Input type="number" min={1} max={72} className="w-28" value={f.sessionIdleHours} onChange={set('sessionIdleHours')} />
            </Field>
            <Checkbox checked={f.updateCheckEnabled} onChange={(v) => setF({ ...f, updateCheckEnabled: v })} label={t('Tự kiểm tra phiên bản mới (chỉ gửi yêu cầu đọc thông tin phát hành, không gửi dữ liệu)')} />
          </div>
        </Card>
        <Card title={t('Cập nhật kho lên Google Sheet')}>
          <div className="space-y-3">
            <div className="text-xs text-slate-500">
              {t('Dán địa chỉ Apps Script Web App của Google Sheet (script.google.com) và mã bí mật tự đặt. Sau đó ở màn Tồn kho bấm nút “Cập nhật lên Google Sheet” là toàn bộ tồn kho được gửi lên Sheet. Mã mẫu Apps Script nằm trong file docs/google-sheet/ryo-house-pos.gs kèm phần mềm.')}
            </div>
            <Field label={t('Địa chỉ Apps Script (Web App URL)')}>
              <Input value={f.googleSheetWebhookUrl ?? ''} onChange={set('googleSheetWebhookUrl')} placeholder="https://script.google.com/macros/s/…/exec" />
            </Field>
            <Field label={t('Mã bí mật (khớp với Apps Script)')}>
              <Input type="password" value={f.googleSheetSecret ?? ''} onChange={set('googleSheetSecret')} />
            </Field>
            <Checkbox checked={!!f.googleSheetRealtime} onChange={(v) => setF({ ...f, googleSheetRealtime: v })} label={t('Cập nhật thời gian thực: bán/nhập/kiểm kê xong tự đẩy tồn kho lên Sheet, mất mạng tự thử lại')} />
          </div>
        </Card>
        <DiscountLimitsCard />
        <ChangePassword />
      </div>
    </div>
  );
}

function BankReconciliation() {
  const q = useQuery({
    queryKey: ['bank-transactions'],
    queryFn: () => api.get<any[]>('/bank/transactions?limit=10'),
    retry: false,
  });
  const origin = window.location.origin;
  const statusLabel: Record<string, string> = {
    matched: t('Đã khớp đơn'),
    matched_sale: t('Đã khớp hóa đơn'),
    amount_mismatch: t('Sai số tiền'),
    unmatched: t('Chưa khớp'),
  };
  return (
    <div className="space-y-2 text-sm">
      <div className="text-xs text-slate-500">
        {t('Đăng ký tài khoản SePay hoặc Casso, liên kết ngân hàng, rồi dán địa chỉ webhook dưới đây. Đặt biến môi trường POS_BANK_WEBHOOK_KEY trên máy chủ bằng cùng một khóa bí mật đã khai trên SePay (API Key) hoặc Casso (secure-token). Cần địa chỉ HTTPS công khai (bản VPS) thì SePay/Casso mới gọi vào được.')}
      </div>
      <div className="rounded bg-slate-100 px-2 py-1 font-mono text-xs break-all">SePay: {origin}/api/v1/bank/webhook/sepay</div>
      <div className="rounded bg-slate-100 px-2 py-1 font-mono text-xs break-all">Casso: {origin}/api/v1/bank/webhook/casso</div>
      <div className="text-xs text-slate-500">{t('Khách quét VietQR và giữ nguyên nội dung chuyển khoản; tiền vào đủ là màn thanh toán tự báo và tự hoàn tất đơn.')}</div>
      {q.data && q.data.length > 0 && (
        <div className="space-y-1">
          <div className="font-semibold">{t('Giao dịch ngân hàng gần nhất')}</div>
          {q.data.map((x) => (
            <div key={x.id} className="flex flex-wrap gap-x-2 rounded border border-slate-200 px-2 py-1 text-xs">
              <span className="font-bold tabular">{money(x.amountMinor)}</span>
              <span>{statusLabel[x.status] ?? x.status}</span>
              <span className="text-slate-500">{x.provider}</span>
              <span className="break-all text-slate-500">{x.content}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function VietQrTest() {
  const [show, setShow] = useState(false);
  const q = useQuery({
    queryKey: ['vietqr-test'],
    queryFn: () => api.get<{ payload: string }>('/settings/vietqr-test'),
    enabled: show,
    retry: false,
  });
  return (
    <div>
      <Button size="sm" variant="outline" onClick={() => setShow(!show)}>
        {show ? t('Ẩn') : t('Thử mã QR 10.000đ (lưu cài đặt trước)')}
      </Button>
      {show && q.data && (
        <div className="mt-2 flex items-center gap-3">
          <QrImage text={q.data.payload} size={140} />
          <div className="text-xs text-slate-500">{t('Quét bằng app ngân hàng để kiểm tra tên chủ tài khoản hiển thị đúng. Không cần chuyển tiền.')}</div>
        </div>
      )}
      {show && q.error && <div className="mt-2 text-sm text-red-600">{errMsg(q.error)}</div>}
    </div>
  );
}

function DiscountLimitsCard() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['discount-limits'], queryFn: () => api.get<DiscountLimits>('/settings/discount-limits') });
  const [lim, setLim] = useState<DiscountLimits | null>(null);
  useEffect(() => {
    if (q.data) setLim(q.data);
  }, [q.data]);
  if (!lim) return null;
  const pct = (bp: number | null) => (bp === null ? '' : String(bp / 100));
  const setPct = (role: 'cashier' | 'manager', k: 'lineBp' | 'orderBp', v: string) => {
    const n = v.trim() === '' ? null : Math.round(Math.min(100, Math.max(0, Number(v.replace(',', '.')) || 0)) * 100);
    setLim({ ...lim, [role]: { ...lim[role], [k]: n } });
  };
  const save = async () => {
    try {
      await api.put('/settings/discount-limits', lim);
      toast(t('Đã lưu hạn mức giảm giá'));
      void qc.invalidateQueries({ queryKey: ['discount-limits'] });
    } catch (e) {
      toast(errMsg(e), 'error');
    }
  };
  return (
    <Card title={t('Hạn mức giảm giá không cần PIN')} actions={<Button size="sm" onClick={() => void save()}>{t('Lưu hạn mức')}</Button>}>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-slate-500">
          <tr>
            <th>{t('Vai trò')}</th>
            <th>{t('% mỗi dòng')}</th>
            <th>{t('% cả đơn')}</th>
            <th>{t('Tối đa / đơn (đ)')}</th>
          </tr>
        </thead>
        <tbody>
          {(['cashier', 'manager'] as const).map((role) => (
            <tr key={role} className="border-t border-slate-100">
              <td className="py-2 font-medium">{role === 'cashier' ? t('Thu ngân') : t('Quản lý')}</td>
              <td className="pr-2">
                <Input placeholder={t('Không giới hạn')} value={pct(lim[role].lineBp)} onChange={(e) => setPct(role, 'lineBp', e.target.value)} />
              </td>
              <td className="pr-2">
                <Input placeholder={t('Không giới hạn')} value={pct(lim[role].orderBp)} onChange={(e) => setPct(role, 'orderBp', e.target.value)} />
              </td>
              <td>
                <MoneyInput placeholder={t('Không giới hạn')} value={lim[role].maxOrderMinor} onChange={(v) => setLim({ ...lim, [role]: { ...lim[role], maxOrderMinor: v } })} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 text-xs text-slate-500">
        {t('Để trống = không giới hạn; 0 = không được tự giảm. Vượt hạn mức cần người có quyền nhập PIN. Chủ cửa hàng không bị giới hạn.')}{' '}
        {t('Ví dụ hiện tại: thu ngân giảm tối đa {pct}% mỗi dòng', { pct: pct(lim.cashier.lineBp) || '∞' })}
        {lim.cashier.maxOrderMinor !== null && t(', {amount} mỗi đơn', { amount: money(lim.cashier.maxOrderMinor) })}.
      </div>
    </Card>
  );
}
