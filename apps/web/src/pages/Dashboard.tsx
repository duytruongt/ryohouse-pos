// SPDX-License-Identifier: GPL-3.0-or-later
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { api } from '../lib/api.ts';
import { money, qty } from '../lib/format.ts';
import { useApp } from '../lib/store.ts';
import { t, tMsg } from '../lib/i18n.ts';
import { Alert, Card, Loading, PageHeader, Stat } from '../components/ui.tsx';

export default function Dashboard() {
  const can = useApp((s) => s.can);
  const me = useApp((s) => s.me)!;
  const q = useQuery({ queryKey: ['dashboard'], queryFn: () => api.get('/reports/dashboard'), refetchInterval: 60_000 });
  const upd = useQuery({ queryKey: ['update-check'], queryFn: () => api.get('/system/update-check'), staleTime: 6 * 3600_000 });
  const d = q.data;

  return (
    <div>
      <PageHeader title={t('Xin chào, {name}', { name: me.user.fullName })}>{t('Tổng quan hoạt động hôm nay')}</PageHeader>
      <div className="mb-4 space-y-2">
        {upd.data?.newer && (
          <Alert kind="info">
            {t('Có phiên bản mới {version}.', { version: upd.data.latest })}{' '}
            <a className="font-semibold underline" href={upd.data.url} target="_blank" rel="noreferrer">
              {t('Xem chi tiết')}
            </a>
          </Alert>
        )}
      </div>
      {q.isLoading ? (
        <Loading />
      ) : !d?.today ? (
        <Card>
          <div className="text-slate-600">
            {t('Bạn đang đăng nhập với vai trò thu ngân. Vào')}{' '}
            <Link className="font-semibold text-brand-700 underline" to="/pos">
              {t('Bán hàng')}
            </Link>{' '}
            {t('để bắt đầu.')}
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 lg:gap-4 lg:grid-cols-4">
            <Stat label={t('Doanh thu thuần hôm nay')} value={money(d.today.netMinor)} sub={t('{orders} đơn · giảm giá {discount}', { orders: d.today.orders, discount: money(d.today.discountMinor) })} />
            <Stat label={t('Lãi gộp hôm nay')} value={money(d.today.grossProfitMinor)} sub={t('Giá vốn {amount}', { amount: money(d.today.cogsMinor) })} tone="green" />
            <Stat label={t('Bán ghi nợ hôm nay')} value={money(d.today.debtSoldMinor)} sub={t('Tổng nợ khách: {amount}', { amount: money(d.debtTotalMinor) })} />
            <Stat label={t('Đơn hủy hôm nay')} value={d.today.voidedCount} sub={money(d.today.voidedTotalMinor)} tone={d.today.voidedCount ? 'red' : undefined} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={t('Doanh thu 7 ngày')}>
              <Bars rows={d.last7} />
            </Card>
            <Card title={t('Bán chạy hôm nay')}>
              {d.top.length === 0 ? (
                <div className="text-sm text-slate-400">{t('Chưa có đơn hàng')}</div>
              ) : (
                <table className="w-full text-sm">
                  <tbody>
                    {d.top.map((it: any) => (
                      <tr key={it.key} className="border-b border-slate-100">
                        <td className="py-1.5">{it.label}</td>
                        <td className="text-right tabular text-slate-500">{qty(it.qtyMilli)}</td>
                        <td className="text-right font-semibold tabular">{money(it.netMinor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
            <Card title={t('Theo hình thức thanh toán')}>
              <HBars
                rows={Object.entries(d.today.byPayment as Record<string, number>).map(([k, v]) => ({
                  label: t(({ cash: 'Tiền mặt', bank_transfer: 'Chuyển khoản', card: 'Thẻ' } as Record<string, string>)[k] ?? k),
                  value: v,
                }))}
              />
            </Card>
            <Card title={t('Sắp hết / hết hàng')}>
              {d.low.length === 0 ? (
                <div className="text-sm text-slate-400">{t('Không có mặt hàng nào hết tồn')}</div>
              ) : (
                <ul className="space-y-1 text-sm">
                  {d.low.map((l: any) => (
                    <li key={l.name} className="flex justify-between">
                      <span>{l.name}</span>
                      <span className="font-semibold text-red-600 tabular">
                        {qty(l.qtyMilli)} {l.unitName}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function Bars({ rows }: { rows: { key: string; label: string; netMinor: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.netMinor));
  if (!rows.length) return <div className="text-sm text-slate-400">{t('Chưa có dữ liệu')}</div>;
  return (
    <div>
      <div className="flex h-44 items-end gap-2 border-b border-slate-200 px-1">
        {rows.map((r) => (
          <div key={r.key} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${r.label}: ${money(r.netMinor)}`}>
            <span className="text-[10px] tabular text-slate-500">{r.netMinor ? money(r.netMinor) : ''}</span>
            <div className="w-full max-w-10 rounded-t bg-brand-500" style={{ height: `${Math.max(2, (r.netMinor / max) * 130)}px` }} />
          </div>
        ))}
      </div>
      <div className="flex gap-2 px-1 pt-1">
        {rows.map((r) => (
          <span key={r.key} className="flex-1 text-center text-[11px] text-slate-500">{r.label}</span>
        ))}
      </div>
    </div>
  );
}

function HBars({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <div className="text-sm text-slate-400">{t('Chưa có')}</div>;
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.label} className="grid grid-cols-[110px_1fr_110px] items-center gap-2 text-sm">
          <span className="truncate text-slate-600">{r.label}</span>
          <div className="h-4 rounded bg-slate-100">
            <div className="h-4 rounded bg-emerald-500" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
          <span className="text-right tabular">{money(r.value)}</span>
        </div>
      ))}
    </div>
  );
}
