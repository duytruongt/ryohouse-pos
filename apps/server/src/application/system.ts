// SPDX-License-Identifier: GPL-3.0-or-later
import fs from 'node:fs';
import { unzipSync } from 'fflate';
import path from 'node:path';
import type { AppContext } from '../core/context.ts';
import { isSetupDone } from './auth.ts';
import { backupStatus } from './backup.ts';

/** Repo GitHub để kiểm tra bản mới, dạng "owner/repo". Trống = tắt kiểm tra. */
export const UPDATE_REPO = process.env.POS_UPDATE_REPO ?? 'duytruongt/ryohouse-pos';

/** Ghi cấu hình cho launcher (đọc trước khi mở cửa sổ Edge). */
export function writeLauncherConfig(ctx: AppContext): void {
  if (ctx.opts.server) return; // máy chủ không có launcher
  const kiosk = isSetupDone(ctx) ? ctx.getSetting<boolean>('kioskPrinting', true) : true;
  try {
    fs.writeFileSync(path.join(ctx.opts.dataDir, 'launcher.json'), JSON.stringify({ kioskPrinting: kiosk }));
  } catch {
    /* dataDir chỉ đọc trong test */
  }
}

let updateCache: { at: number; data: unknown } | null = null;

export async function checkForUpdate(ctx: AppContext, force = false): Promise<{ enabled: boolean; current: string; latest?: string; url?: string; downloadUrl?: string; notes?: string; newer?: boolean; error?: string; repo?: string }> {
  const current = ctx.opts.version;
  if (!UPDATE_REPO || !ctx.getSetting<boolean>('updateCheckEnabled', true)) return { enabled: false, current };
  if (!force && updateCache && Date.now() - updateCache.at < 6 * 3600_000) return updateCache.data as any;
  try {
    const res = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'pos-holoai-update-check' },
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 404) {
      // Chưa có Release: đọc phiên bản thẳng trên nhánh main, tải gói mã nguồn main.
      const raw = await fetch(`https://raw.githubusercontent.com/${UPDATE_REPO}/main/package.json`, {
        headers: { 'User-Agent': 'pos-holoai-update-check' },
        signal: AbortSignal.timeout(8000),
      });
      if (!raw.ok) throw new Error(`HTTP ${raw.status}`);
      const pkg = (await raw.json()) as { version?: string };
      const latest = pkg.version ?? current;
      const data = {
        enabled: true, current, latest,
        url: `https://github.com/${UPDATE_REPO}`,
        downloadUrl: `https://github.com/${UPDATE_REPO}/archive/refs/heads/main.zip`,
        repo: UPDATE_REPO, newer: compareVersions(latest, current) > 0,
      };
      updateCache = { at: Date.now(), data };
      return data;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const j = (await res.json()) as { tag_name: string; html_url: string; body?: string; assets?: { name: string; browser_download_url: string }[] };
    const latest = j.tag_name.replace(/^v/, '');
    const asset = (j.assets ?? []).find((a) => /\.(zip|exe|msi)$/i.test(a.name)) ?? (j.assets ?? [])[0];
    const data = { enabled: true, current, latest, url: j.html_url, downloadUrl: asset?.browser_download_url ?? j.html_url, repo: UPDATE_REPO, notes: (j.body ?? '').slice(0, 2000), newer: compareVersions(latest, current) > 0 };
    updateCache = { at: Date.now(), data };
    return data;
  } catch (e) {
    return { enabled: true, current, error: `Không kiểm tra được bản mới (${(e as Error).message})` };
  }
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.-]/).map((x) => Number(x) || 0);
  const pb = b.split(/[.-]/).map((x) => Number(x) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Gói chẩn đoán: phiên bản, trạng thái, log gần nhất. KHÔNG kèm dữ liệu khách hàng/bán hàng. */
export function diagnostics(ctx: AppContext) {
  const logDir = path.join(ctx.opts.dataDir, 'logs');
  let logs: string[] = [];
  try {
    const files = fs.readdirSync(logDir).filter((f) => f.endsWith('.log')).sort().reverse().slice(0, 2);
    logs = files.flatMap((f) => {
      const lines = fs.readFileSync(path.join(logDir, f), 'utf8').split('\n').slice(-300);
      return lines.map((l) => l.replace(/"(phone|name|username|customer[^"]*)":"[^"]*"/gi, '"$1":"***"'));
    });
  } catch {
    /* không có log */
  }
  return {
    generatedAt: new Date().toISOString(),
    version: ctx.opts.version,
    node: process.versions.node,
    sqlite: process.versions.sqlite,
    platform: `${process.platform} ${process.arch}`,
    schema: ctx.db.schemaVersion(),
    integrity: ctx.getMeta('last_integrity_check'),
    backup: isSetupDone(ctx) ? backupStatus(ctx) : null,
    counts: isSetupDone(ctx)
      ? {
          products: ctx.db.get<any>('SELECT COUNT(*) AS n FROM products')!.n,
          sales: ctx.db.get<any>('SELECT COUNT(*) AS n FROM sales')!.n,
          outboxPending: ctx.db.get<any>('SELECT COUNT(*) AS n FROM outbox_events WHERE synced_at IS NULL')!.n,
        }
      : null,
    logs,
  };
}

/** Cập nhật một chạm: tải mã nguồn mới nhất trên nhánh main về, ghi đè tại chỗ
 *  (giữ nguyên data/, runtime/, node_modules/), rồi thoát với mã 42 để file chạy
 *  tự đóng gói lại và mở lại phần mềm. */
export async function applyUpdate(ctx: AppContext): Promise<{ ok: true; latest: string }> {
  const check = await checkForUpdate(ctx, true);
  if (!check.newer) throw new Error('Bạn đang dùng bản mới nhất.');
  const root = path.dirname(ctx.opts.dataDir);
  if (!fs.existsSync(path.join(root, 'package.json'))) throw new Error('Không xác định được thư mục phần mềm để cập nhật.');
  const res = await fetch(`https://github.com/${UPDATE_REPO}/archive/refs/heads/main.zip`, {
    headers: { 'User-Agent': 'pos-holoai-update' },
    signal: AbortSignal.timeout(120_000),
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`Không tải được bản cập nhật (HTTP ${res.status}).`);
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
  let written = 0;
  for (const [name, content] of Object.entries(files)) {
    const rel = name.replace(/^[^/]+\//, '');
    if (!rel || rel.endsWith('/')) continue;
    if (/^(data|runtime|node_modules|\.git)\//.test(rel)) continue;
    const dest = path.join(root, rel);
    if (!dest.startsWith(root + path.sep)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content);
    written++;
  }
  if (!written) throw new Error('Gói cập nhật trống.');
  fs.writeFileSync(path.join(root, '.update-pending'), check.latest ?? '');
  setTimeout(() => process.exit(42), 800);
  return { ok: true, latest: check.latest ?? '' };
}
