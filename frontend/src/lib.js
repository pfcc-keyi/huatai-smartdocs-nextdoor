export async function api(path, options) {
  const res = await fetch(path, options);
  return res.json();
}

export function postJson(path, body) {
  return api(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function formatSize(bytes) {
  if (bytes === null || bytes === undefined) return '';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

export const fmt = (n) => Number(n || 0).toLocaleString('en-US');

export function archiveLink(loom, route) {
  if (!loom?.loom_fe_url) return null;
  return route ? `${loom.loom_fe_url}/#/${route}` : loom.loom_fe_url;
}

export const SAMPLE_CONTRACT_URL =
  '/samples/workday_batch_flat/%E9%99%B3%E5%A4%A7%E6%96%87_%E5%83%B1%E5%82%AD%E5%90%88%E7%B4%84_2026.pdf';
export const SAMPLE_TIFF_URL =
  '/samples/shared_drive_reconcile/%E6%AD%B7%E5%8F%B2%E4%BA%BA%E4%BA%8B%E5%8D%A1_1998_%E5%BC%B5%E5%81%89%E6%98%8E.tiff';
export const SAMPLE_BOOKLET_URL = '/samples/pfile_scans/PFILE_BOOKLET_HTHK-1001_ChanTaiMan_44img.pdf';
