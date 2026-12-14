/**
 * SEB Web API: wspólne zaplecze dla stron na GitHub Pages.
 * Każda strona ma własny folder na Dysku: "SEB Web Data/<app>".
 * Wszystkie wywołania: POST, Content-Type text/plain, ciało JSON:
 *   { key, app, action, ...parametry }
 * Akcje: ping, list, get, save, delete
 */

const ROOT_NAME = 'SEB Web Data';
const MAX_BYTES = 40 * 1024 * 1024; // 40 MB na plik

/** Uruchom raz z edytora: tworzy klucz i wypisuje go w dzienniku wykonania. */
function ustawKlucz() {
  const key = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('API_KEY', key);
  rootFolder_();
  Logger.log('Twój klucz API (skopiuj go): ' + key);
}

/** Uruchom z edytora, gdy zgubisz klucz. */
function pokazKlucz() {
  Logger.log('Klucz API: ' + PropertiesService.getScriptProperties().getProperty('API_KEY'));
}

function doGet() {
  return out_({ ok: true, info: 'SEB Web API działa. Używaj POST.' });
}

function doPost(e) {
  let p;
  try {
    p = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return out_({ ok: false, error: 'Niepoprawny JSON' });
  }
  return handle_(p);
}

function handle_(p) {
  try {
    const key = PropertiesService.getScriptProperties().getProperty('API_KEY');
    if (!key) return out_({ ok: false, error: 'Brak klucza. Uruchom funkcję ustawKlucz w edytorze.' });
    if (p.key !== key) return out_({ ok: false, error: 'Zły klucz API' });

    const app = String(p.app || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!app) return out_({ ok: false, error: 'Brak nazwy aplikacji (app)' });
    const folder = appFolder_(app);

    switch (p.action) {
      case 'ping':   return out_({ ok: true, app: app });
      case 'list':   return out_({ ok: true, files: list_(folder) });
      case 'get':    return out_(get_(folder, p.id));
      case 'save':   return out_(save_(folder, p.name, p.mimeType, p.data));
      case 'delete': return out_(del_(folder, p.id));
      default:       return out_({ ok: false, error: 'Nieznana akcja: ' + p.action });
    }
  } catch (err) {
    return out_({ ok: false, error: String((err && err.message) || err) });
  }
}

function list_(folder) {
  const it = folder.searchFiles('trashed = false');
  const files = [];
  while (it.hasNext()) {
    const f = it.next();
    files.push({
      id: f.getId(),
      name: f.getName(),
      mimeType: f.getMimeType(),
      size: f.getSize(),
      updated: f.getLastUpdated().toISOString()
    });
  }
  files.sort((a, b) => b.updated.localeCompare(a.updated));
  return files;
}

function get_(folder, id) {
  const f = fileInFolder_(folder, id);
  if (!f) return { ok: false, error: 'Nie ma takiego pliku' };
  const blob = f.getBlob();
  return {
    ok: true,
    name: f.getName(),
    mimeType: blob.getContentType(),
    data: Utilities.base64Encode(blob.getBytes())
  };
}

function save_(folder, name, mimeType, data) {
  name = String(name || '').replace(/[\\/:*?"<>|]/g, '_').trim();
  if (!name) return { ok: false, error: 'Brak nazwy pliku' };
  if (!data) return { ok: false, error: 'Brak danych pliku' };
  const bytes = Utilities.base64Decode(data);
  if (bytes.length > MAX_BYTES) return { ok: false, error: 'Plik większy niż 40 MB' };

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const same = folder.searchFiles('title = "' + name.replace(/"/g, '\\"') + '" and trashed = false');
    while (same.hasNext()) same.next().setTrashed(true);
    const blob = Utilities.newBlob(bytes, mimeType || 'application/octet-stream', name);
    const f = folder.createFile(blob);
    return { ok: true, id: f.getId(), name: f.getName() };
  } finally {
    lock.releaseLock();
  }
}

function del_(folder, id) {
  const f = fileInFolder_(folder, id);
  if (!f) return { ok: false, error: 'Nie ma takiego pliku' };
  f.setTrashed(true);
  return { ok: true };
}

function fileInFolder_(folder, id) {
  if (!id) return null;
  let f;
  try { f = DriveApp.getFileById(String(id)); } catch (err) { return null; }
  if (f.isTrashed()) return null;
  const parents = f.getParents();
  while (parents.hasNext()) {
    if (parents.next().getId() === folder.getId()) return f;
  }
  return null;
}

function rootFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('ROOT_ID');
  if (id) {
    try {
      const f = DriveApp.getFolderById(id);
      if (!f.isTrashed()) return f;
    } catch (err) {}
  }
  const it = DriveApp.getRootFolder().getFoldersByName(ROOT_NAME);
  const root = it.hasNext() ? it.next() : DriveApp.getRootFolder().createFolder(ROOT_NAME);
  props.setProperty('ROOT_ID', root.getId());
  return root;
}

function appFolder_(app) {
  const root = rootFolder_();
  const it = root.getFoldersByName(app);
  return it.hasNext() ? it.next() : root.createFolder(app);
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
