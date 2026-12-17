// Fitur tambahan: takaran dan pengeluaran
const box = (id, html) => { const d = document.createElement('div'); d.id = id; d.className = 'p-4 bg-white rounded-2xl border border-slate-100 text-xs space-y-2'; d.innerHTML = html; return d; };
const field = 'class="px-3 py-2 rounded-xl border border-slate-200"';

// Takaran per porsi: "Beras 100 g, Telur 2 butir"
buildShopping = function () {
  const map = {}, people = (currentPlan && currentPlan.orang) || 1;
  (currentPlan ? currentPlan.schedule : []).forEach(d => d.daftarMenu.forEach(s => {
    if (s.makanan.tipe !== 'masak') return;
    (s.makanan.bahan || []).forEach(raw => {
      const m = raw.trim().match(/^(.*?)\s+(\d+(?:[.,]\d+)*)\s*([a-zA-Z]*)$/);
      const name = m ? m[1] : raw.trim(), unit = m ? m[3].toLowerCase() : '';
      if (!name) return;
      const it = map[name.toLowerCase() + (m ? '|' + unit : '')] ||= { base: name, unit, qty: 0, count: 0 };
      it.count++;
      if (m) it.qty += parseFloat((/^[1-9]\d{0,2}(\.\d{3})+$/.test(m[2]) ? m[2].replace(/\./g, "") : m[2]).replace(",", ".")) * people;
      it.name = it.qty ? `${it.base} — ${+it.qty.toFixed(2)} ${it.unit}` : it.base;
    });
  }));
  return map;
};

// Pengeluaran aktual
function renderExpenses() {
  if (!currentUser) return;
  const list = read(K('expenses'), []), total = list.reduce((t, x) => t + x.amount, 0);
  const left = (currentPlan?.budgetTotal || 0) - total;
  $('exp-total').textContent = `Terpakai ${rp(total)}, ${left < 0 ? 'lebih ' + rp(-left) : 'sisa ' + rp(left)}`;
  $('exp-list').innerHTML = list.map((x, i) => `<li class="flex justify-between"><span>${esc(x.date)} ${esc(x.note)}</span><span>${rp(x.amount)} <button data-i="${i}" class="text-red-600">hapus</button></span></li>`).join('');
}
const baseTab = switchTab;
switchTab = t => { baseTab(t); if (t === 'shopping') renderExpenses(); };

$('sec-shopping').append(box('exp', `<h3 class="font-bold">Pengeluaran aktual</h3><p id="exp-total"></p>
  <input id="exp-note" placeholder="Catatan" ${field}> <input id="exp-amount" type="number" min="1" placeholder="Jumlah (Rp)" ${field}>
  <button id="exp-add" class="px-3 py-2 rounded-xl bg-emerald-600 text-white">Catat</button><ul id="exp-list" class="space-y-1"></ul>`));
$('exp-add').onclick = () => {
  const amount = +$('exp-amount').value;
  if (!(amount > 0)) return showToast('Jumlah harus lebih dari 0', true);
  write(K('expenses'), [...read(K('expenses'), []), { amount, note: $('exp-note').value.trim(), date: new Date().toLocaleDateString('id-ID') }]);
  $('exp-amount').value = $('exp-note').value = ''; renderExpenses();
};
$('exp-list').onclick = e => { const i = e.target.dataset.i; if (i === undefined) return; write(K('expenses'), read(K('expenses'), []).filter((_, n) => n != i)); renderExpenses(); };

$('food-bahan').placeholder = 'Beras 100 g, Telur 1 butir';

// Tombol mata: lihat/sembunyikan kata sandi
const pw = $('auth-password'), wrap = document.createElement('div'), eye = document.createElement('button');
wrap.style.position = 'relative'; pw.before(wrap); wrap.append(pw, eye);
pw.style.paddingRight = '44px'; eye.type = 'button'; eye.id = 'toggle-pw';
eye.style.cssText = 'position:absolute;right:12px;top:50%;transform:translateY(-50%);color:#64748b';
const setEye = show => {
  pw.type = show ? 'text' : 'password';
  eye.setAttribute('aria-label', show ? 'Sembunyikan kata sandi' : 'Lihat kata sandi');
  eye.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>${show ? '<path d="M4 4l16 16"/>' : ''}</svg>`;
};
eye.onclick = () => setEye(pw.type === 'password');
$('form-auth').addEventListener('reset', () => setEye(false));
setEye(false);

// Kosongkan catatan pengeluaran saat mulai minggu baru
const tombolReset = document.createElement('button');
tombolReset.textContent = 'Mulai minggu baru (hapus semua catatan)';
tombolReset.className = 'text-red-600';
tombolReset.onclick = () => { if (confirm('Hapus semua catatan pengeluaran?')) { write(K('expenses'), []); renderExpenses(); } };
$('exp').append(tombolReset);
