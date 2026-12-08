// Free reference discovery through Wikimedia Commons.
// This retrieves photographs only; WorldForge never downloads ready-made 3D meshes.
const ALLOWED_LICENSE = /^(CC0|Public domain|PD|CC BY(?:-SA)?(?:\s|$))/i;
const clean = value => String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#039;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/\s+/g,' ').trim();

export async function searchCommonsImages(query, { fetchImpl = globalThis.fetch, limit = 16 } = {}) {
  const term = String(query ?? '').trim();
  if (term.length < 2) throw new TypeError('Введите минимум два символа для поиска.');
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrsearch: term + ' filetype:bitmap',
    gsrnamespace: '6',
    gsrlimit: String(Math.max(1, Math.min(30, Math.floor(limit)))),
    prop: 'imageinfo',
    iiprop: 'url|size|extmetadata',
    iiurlwidth: '1000',
    format: 'json',
    origin: '*'
  }).toString();
  const response = await fetchImpl(url.toString(), { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Wikimedia Commons вернул HTTP ' + response.status);
  const payload = await response.json();
  const pages = Object.values(payload?.query?.pages ?? {});
  return pages.map(page => {
    const info = page.imageinfo?.[0];
    const meta = info?.extmetadata ?? {};
    const license = clean(meta.LicenseShortName?.value);
    if (!info || !info.thumburl || !ALLOWED_LICENSE.test(license)) return null;
    return {
      title: clean(page.title).replace(/^File:/, ''),
      thumbnailUrl: info.thumburl,
      imageUrl: info.url,
      sourceUrl: info.descriptionurl,
      width: info.width,
      height: info.height,
      license,
      licenseUrl: meta.LicenseUrl?.value ?? '',
      author: clean(meta.Artist?.value || 'Автор не указан'),
      credit: clean(meta.Credit?.value || '')
    };
  }).filter(Boolean);
}

/** Resolve one known Commons file title while applying the same open-license filter as search. */
export async function lookupCommonsImageByTitle(title, { fetchImpl = globalThis.fetch } = {}) {
  const fileTitle = String(title ?? '').trim().replace(/^File:/i, '');
  if (fileTitle.length < 2) throw new TypeError('Введите название файла Wikimedia Commons.');
  const url = new URL('https://commons.wikimedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query',
    titles: 'File:' + fileTitle,
    prop: 'imageinfo',
    iiprop: 'url|size|extmetadata',
    iiurlwidth: '1000',
    format: 'json',
    origin: '*'
  }).toString();
  const response = await fetchImpl(url.toString(), { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Wikimedia Commons вернул HTTP ' + response.status);
  const payload = await response.json();
  const page = Object.values(payload?.query?.pages ?? {})[0];
  const info = page?.imageinfo?.[0];
  const meta = info?.extmetadata ?? {};
  const license = clean(meta.LicenseShortName?.value);
  if (!info || !info.thumburl || !ALLOWED_LICENSE.test(license)) return null;
  return {
    title: clean(page.title).replace(/^File:/, ''),
    thumbnailUrl: info.thumburl,
    imageUrl: info.url,
    sourceUrl: info.descriptionurl,
    width: info.width,
    height: info.height,
    license,
    licenseUrl: meta.LicenseUrl?.value ?? '',
    author: clean(meta.Artist?.value || 'Автор не указан'),
    credit: clean(meta.Credit?.value || '')
  };
}
