/* SEB Web API: klient wspólny dla wszystkich stron.
   Adres skryptu i klucz są zapisywane tylko w tej przeglądarce (localStorage),
   nigdy w repozytorium. */
window.SebApi = (() => {
  const K_URL = 'seb.api.url', K_KEY = 'seb.api.key';
  const get = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  function config() { return { url: get(K_URL), key: get(K_KEY) }; }
  function save(url, key) { set(K_URL, String(url).trim()); set(K_KEY, String(key).trim()); }
  function ready() { const c = config(); return !!(c.url && c.key); }

  async function call(app, action, params = {}) {
    const c = config();
    if (!c.url || !c.key) throw new Error('Brak ustawień połączenia z Dyskiem');
    const r = await fetch(c.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({}, params, { key: c.key, app, action }))
    });
    if (!r.ok) throw new Error('Serwer zwrócił HTTP ' + r.status);
    let j;
    try { j = await r.json(); } catch (e) { throw new Error('Serwer nie zwrócił JSON. Sprawdź adres i dostęp „Każdy”.'); }
    if (!j.ok) throw new Error(j.error || 'Błąd serwera');
    return j;
  }

  async function fileToBase64(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return btoa(s);
  }

  function base64ToBytes(b64) {
    const s = atob(b64), u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }

  /* Okno ustawień połączenia, wspólne dla wszystkich stron. onSaved wywoływane po zapisie. */
  function openSettings(app, onSaved) {
    let d = document.getElementById('sebApiDlg');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'sebApiDlg';
      d.innerHTML =
        '<form method="dialog" style="display:grid;gap:12px;min-width:min(520px,86vw);font:16px/1.5 inherit">' +
        '<h3 style="margin:0;font-size:22px">Połączenie z Dyskiem Google</h3>' +
        '<label>Adres aplikacji internetowej Apps Script<br><input id="sebApiUrl" type="url" placeholder="https://script.google.com/macros/s/.../exec" style="width:100%;height:44px;padding:0 10px"></label>' +
        '<label>Klucz API<br><input id="sebApiKey" type="password" autocomplete="off" style="width:100%;height:44px;padding:0 10px"></label>' +
        '<p id="sebApiMsg" role="status" style="margin:0;min-height:1.5em"></p>' +
        '<div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">' +
        '<button type="button" id="sebApiTest" style="height:44px;padding:0 16px">Sprawdź</button>' +
        '<button type="button" id="sebApiCancel" style="height:44px;padding:0 16px">Anuluj</button>' +
        '<button type="button" id="sebApiSave" style="height:44px;padding:0 16px;font-weight:600">Zapisz</button>' +
        '</div></form>';
      document.body.appendChild(d);
      d.style.cssText = 'border:1px solid #c9d1dc;border-radius:12px;padding:20px;max-width:92vw';
      d.querySelector('#sebApiCancel').onclick = () => d.close();
      d.querySelector('#sebApiTest').onclick = async () => {
        const msg = d.querySelector('#sebApiMsg');
        const old = config();
        save(d.querySelector('#sebApiUrl').value, d.querySelector('#sebApiKey').value);
        msg.textContent = 'Sprawdzam…';
        try { await call(d.dataset.app, 'ping'); msg.textContent = 'Połączenie działa.'; }
        catch (e) { msg.textContent = 'Błąd: ' + e.message; }
        save(old.url, old.key);
      };
      d.querySelector('#sebApiSave').onclick = () => {
        save(d.querySelector('#sebApiUrl').value, d.querySelector('#sebApiKey').value);
        d.close();
        if (d._onSaved) d._onSaved();
      };
    }
    const c = config();
    d.dataset.app = app;
    d._onSaved = onSaved;
    d.querySelector('#sebApiUrl').value = c.url;
    d.querySelector('#sebApiKey').value = c.key;
    d.querySelector('#sebApiMsg').textContent = '';
    d.showModal();
  }

  return { config, save, ready, call, fileToBase64, base64ToBytes, openSettings };
})();
