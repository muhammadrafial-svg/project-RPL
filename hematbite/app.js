// HematBite v2 — state, auth, generator, riwayat, katalog
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rp = n => 'Rp' + Math.round(n).toLocaleString('id-ID');
const CATS = ['sarapan', 'siang', 'malam'];
let isRegisterMode = false, currentUser = null, foods = [], currentPlan = null, checkedShoppingItems = {}, toastTimer;

const K = k => `hb_${currentUser.username.toLowerCase()}_${k}`;
const read = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const getUsers = () => read('hematbite_users', []);

// ---------- AUTH ----------
async function sha(pw, salt) {
    if (!(window.crypto && crypto.subtle)) return 'plain:' + pw; // fallback konteks non-secure
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + pw));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
const newSalt = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

function checkAuth() {
    const session = read('hematbite_session', null);
    const valid = session && getUsers().some(u => u.username.toLowerCase() === session.username.toLowerCase());
    const login = $('screen-login'), app = $('screen-app');
    if (valid) {
        currentUser = session;
        login.classList.add('hidden'); app.classList.remove('hidden'); app.classList.add('flex');
        $('user-display-name').textContent = currentUser.username;
        loadData();
    } else {
        currentUser = null;
        login.classList.remove('hidden'); app.classList.add('hidden'); app.classList.remove('flex');
    }
}

function toggleAuthMode() {
    isRegisterMode = !isRegisterMode;
    const r = isRegisterMode;
    $('auth-title').textContent = r ? 'Daftar Akun Baru' : 'Masuk ke HematBite';
    $('auth-subtitle').textContent = r ? 'Buat akun (kata sandi minimal 6 karakter)' : 'Masukkan nama pengguna dan kata sandi kamu';
    $('btn-auth-submit').textContent = r ? 'Daftar Akun' : 'Masuk Sekarang';
    $('auth-switch-text').textContent = r ? 'Sudah punya akun?' : 'Belum punya akun?';
    $('btn-auth-switch').textContent = r ? 'Masuk di sini' : 'Daftar Akun';
}

function startSession(username) { write('hematbite_session', { username }); checkAuth(); }

async function handleAuth(e) {
    e.preventDefault();
    const username = $('auth-username').value.trim(), password = $('auth-password').value;
    if (!username || !password) return;
    const users = getUsers();
    const found = users.find(u => u.username.toLowerCase() === username.toLowerCase());
    if (isRegisterMode) {
        if (found) return showToast('Akun sudah terdaftar. Silakan masuk atau pakai nama lain.', true);
        if (password.length < 6) return showToast('Kata sandi minimal 6 karakter', true);
        const salt = newSalt();
        users.push({ username, salt, hash: await sha(password, salt) });
        write('hematbite_users', users);
        startSession(username); showToast('Registrasi berhasil!');
    } else {
        if (!found) return showToast('Akun belum terdaftar. Silakan daftar dulu.', true);
        let ok = false;
        if (found && found.password !== undefined) { // migrasi akun lama (plaintext) -> hash
            ok = found.password === password || found.password === password.trim();
            if (ok) { found.salt = newSalt(); found.hash = await sha(password, found.salt); delete found.password; write('hematbite_users', users); }
        } else if (found) ok = found.hash === await sha(password, found.salt);
        if (!ok) return showToast('Kata sandi salah!', true);
        startSession(found.username); showToast('Berhasil masuk!');
    }
    $('form-auth').reset();
}

function logout() { localStorage.removeItem('hematbite_session'); checkAuth(); showToast('Berhasil keluar!'); }

async function changePassword() {
    const old = prompt('Kata sandi lama:'); if (old === null) return;
    const nw = prompt('Kata sandi baru (min. 6 karakter):'); if (nw === null) return;
    if (nw.length < 6) return showToast('Kata sandi minimal 6 karakter', true);
    const users = getUsers(), u = users.find(x => x.username.toLowerCase() === currentUser.username.toLowerCase());
    if (!u || u.hash !== await sha(old, u.salt)) return showToast('Kata sandi lama salah', true);
    u.salt = newSalt(); u.hash = await sha(nw, u.salt);
    write('hematbite_users', users); showToast('Kata sandi diganti!');
}

function deleteAccount() {
    if (!confirm('Hapus akun beserta semua data (katalog, rencana, riwayat)? Tidak bisa dibatalkan.')) return;
    const p = `hb_${currentUser.username.toLowerCase()}_`;
    Object.keys(localStorage).filter(k => k.startsWith(p)).forEach(k => localStorage.removeItem(k));
    write('hematbite_users', getUsers().filter(u => u.username.toLowerCase() !== currentUser.username.toLowerCase()));
    logout();
}

// ---------- DATA SEED ----------
const DEFAULT_FOODS = [
    { id: "f1", nama: "Nasi Uduk Telur Balado", harga: 10000, kategori: "sarapan", tipe: "beli", bahan: [] },
    { id: "f2", nama: "Lontong Sayur", harga: 12000, kategori: "sarapan", tipe: "beli", bahan: [] },
    { id: "f3", nama: "Bubur Ayam", harga: 10000, kategori: "sarapan", tipe: "beli", bahan: [] },
    { id: "f4", nama: "Roti Bakar & Telur", harga: 8000, kategori: "sarapan", tipe: "masak", bahan: ["Roti tawar", "Telur", "Mentega"] },
    { id: "f5", nama: "Oatmeal & Pisang", harga: 7000, kategori: "sarapan", tipe: "masak", bahan: ["Oatmeal", "Pisang", "Susu"] },
    { id: "f6", nama: "Nasi Goreng Telur", harga: 9000, kategori: "sarapan", tipe: "masak", bahan: ["Nasi", "Telur", "Bawang", "Kecap"] },
    { id: "f7", nama: "Nasi Warteg (Sayur + Telur)", harga: 13000, kategori: "siang", tipe: "beli", bahan: [] },
    { id: "f8", nama: "Nasi Warteg (Ayam + Sayur)", harga: 18000, kategori: "siang", tipe: "beli", bahan: [] },
    { id: "f9", nama: "Nasi Ayam Geprek", harga: 15000, kategori: "siang", tipe: "beli", bahan: [] },
    { id: "f10", nama: "Nasi Padang Rendang", harga: 22000, kategori: "siang", tipe: "beli", bahan: [] },
    { id: "f11", nama: "Soto Ayam & Nasi", harga: 15000, kategori: "siang", tipe: "beli", bahan: [] },
    { id: "f12", nama: "Mie Ayam", harga: 12000, kategori: "siang", tipe: "beli", bahan: [] },
    { id: "f13", nama: "Tumis Kangkung & Tempe Goreng", harga: 10000, kategori: "siang", tipe: "masak", bahan: ["Kangkung", "Tempe", "Bawang", "Cabai"] },
    { id: "f14", nama: "Ayam Goreng Lengkuas + Nasi", harga: 16000, kategori: "siang", tipe: "masak", bahan: ["Ayam", "Lengkuas", "Bumbu halus", "Beras"] },
    { id: "f15", nama: "Tahu Telur Bumbu Kacang", harga: 11000, kategori: "siang", tipe: "masak", bahan: ["Tahu", "Telur", "Kacang tanah", "Kecap"] },
    { id: "f16", nama: "Sup Sayur & Perkedel", harga: 12000, kategori: "siang", tipe: "masak", bahan: ["Kentang", "Wortel", "Buncis", "Telur"] },
    { id: "f17", nama: "Pecel Lele + Nasi", harga: 16000, kategori: "malam", tipe: "beli", bahan: [] },
    { id: "f18", nama: "Nasi Goreng Spesial", harga: 16000, kategori: "malam", tipe: "beli", bahan: [] },
    { id: "f19", nama: "Sate Ayam + Lontong", harga: 20000, kategori: "malam", tipe: "beli", bahan: [] },
    { id: "f20", nama: "Capcay Ayam + Nasi", harga: 17000, kategori: "malam", tipe: "beli", bahan: [] },
    { id: "f21", nama: "Bebek Goreng + Nasi", harga: 25000, kategori: "malam", tipe: "beli", bahan: [] },
    { id: "f22", nama: "Tumis Buncis Bakso + Nasi", harga: 11000, kategori: "malam", tipe: "masak", bahan: ["Buncis", "Bakso", "Bawang", "Beras"] },
    { id: "f23", nama: "Telur Dadar Crispy & Sambal", harga: 8000, kategori: "malam", tipe: "masak", bahan: ["Telur", "Tepung terigu", "Cabai", "Beras"] },
    { id: "f24", nama: "Sambal Goreng Ati Ampela", harga: 14000, kategori: "malam", tipe: "masak", bahan: ["Ati ampela", "Cabai merah", "Santan", "Beras"] }
];

function loadData() {
    foods = read(K('foods'), null);
    if (!foods) { foods = read('hematbite_foods', null) || DEFAULT_FOODS.map(f => ({ ...f })); saveFoods(); }
    checkedShoppingItems = read(K('checked'), {});
    currentPlan = read(K('plan'), null);
    if (currentPlan && currentPlan.schedule) {
        $('input-budget').value = currentPlan.budgetTotal; $('input-days').value = currentPlan.jumlahHari;
        $('input-meals').value = currentPlan.frekuensiMakan; $('input-type').value = currentPlan.tipeMakanan;
        $('input-people').value = currentPlan.orang || 1;
        renderPlan();
    } else { currentPlan = null; handleGenerate(null, true); }
    renderHistory();
}
const saveFoods = () => write(K('foods'), foods);
const savePlanState = () => write(K('plan'), currentPlan);

function switchTab(tab) {
    ['plan', 'shopping', 'catalog'].forEach(t => {
        $('sec-' + t).classList.toggle('hidden', t !== tab);
        $('tab-' + t).className = 'px-3 py-1.5 rounded-lg transition ' + (t === tab ? 'bg-white text-emerald-700 shadow-sm' : 'hover:text-emerald-100 text-white/80');
    });
    if (tab === 'shopping') renderShoppingList();
    if (tab === 'catalog') renderCatalog();
}

// ---------- GENERATOR ----------
function getPool(cat, type, excludeId) {
    const ok = f => (type === 'semua' || f.tipe === type) && f.id !== excludeId;
    let p = foods.filter(f => ok(f) && f.kategori === cat);
    if (!p.length && cat === 'malam') p = foods.filter(f => ok(f) && f.kategori === 'siang');
    return p;
}
const rand = a => a[Math.floor(Math.random() * a.length)];

function handleGenerate(e, silent) {
    if (e && e.preventDefault) e.preventDefault();
    const budget = Math.max(10000, parseFloat($('input-budget').value) || 150000);
    const days = parseInt($('input-days').value) || 7, meals = parseInt($('input-meals').value) || 3;
    const people = Math.max(1, Math.min(20, parseInt($('input-people').value) || 1)), type = $('input-type').value;
    const cats = meals === 2 ? ['siang', 'malam'] : ['sarapan', 'siang', 'malam'];
    const empty = cats.find(c => !getPool(c, type).length);
    if (empty) return showToast(`Katalog belum punya menu "${empty}" untuk tipe ini. Tambahkan dulu di tab Katalog.`, true);

    const locks = {};
    if (currentPlan) currentPlan.schedule.forEach(d => d.daftarMenu.forEach(m => { if (m.isLocked && d.hariKe <= days && cats.includes(m.kategori)) locks[d.hariKe + m.kategori] = m; }));
    const mealBudget = budget / days / meals / people;

    let best = null;
    for (let t = 0; t < 80; t++) { // cari kombinasi terbaik: tidak melebihi budget, minim duplikat
        const used = {}; let total = 0; const schedule = [];
        for (let d = 1; d <= days; d++) {
            const dm = cats.map(cat => {
                let slot = locks[d + cat];
                if (!slot) {
                    const pool = getPool(cat, type), cheap = pool.filter(f => f.harga <= mealBudget * 1.25);
                    const arr = cheap.length ? cheap : pool, fresh = arr.filter(f => !used[f.id]);
                    slot = { kategori: cat, makanan: rand(fresh.length ? fresh : arr), isLocked: false };
                }
                used[slot.makanan.id] = (used[slot.makanan.id] || 0) + 1;
                total += slot.makanan.harga * people;
                return { ...slot };
            });
            schedule.push({ hariKe: d, daftarMenu: dm });
        }
        const dup = Object.values(used).reduce((a, c) => a + (c > 1 ? (c - 1) * 3000 : 0), 0);
        const score = (total > budget ? 1e9 + total : (budget - total) * 0.3) + dup;
        if (!best || score < best.score) best = { score, total, schedule };
    }
    currentPlan = { budgetTotal: budget, jumlahHari: days, frekuensiMakan: meals, tipeMakanan: type, orang: people, totalPengeluaran: best.total, schedule: best.schedule };
    savePlanState(); pruneChecked(); renderPlan();
    if (best.total > budget) showToast('Budget terlalu kecil untuk katalog saat ini, total melebihi budget.', true);
    else if (!silent) showToast('Rencana makan berhasil diperbarui!');
}

function recalc() {
    const p = currentPlan.orang || 1;
    currentPlan.totalPengeluaran = currentPlan.schedule.reduce((a, d) => a + d.daftarMenu.reduce((b, m) => b + m.makanan.harga * p, 0), 0);
    savePlanState();
}

// ---------- RENDER PLAN ----------
function renderPlan() {
    if (!currentPlan) return;
    const p = currentPlan, ppl = p.orang || 1;
    $('sum-target').textContent = rp(p.budgetTotal);
    $('sum-actual').textContent = rp(p.totalPengeluaran);
    const diff = p.budgetTotal - p.totalPengeluaran;
    $('sum-diff').textContent = (diff >= 0 ? '+' : '-') + rp(Math.abs(diff));
    $('sum-diff').className = `text-lg font-extrabold ${diff >= 0 ? 'text-blue-600' : 'text-rose-600'}`;
    $('sum-avg').textContent = rp(p.totalPengeluaran / (p.jumlahHari * p.frekuensiMakan * ppl)) + (ppl > 1 ? '/orang' : '');

    $('plan-grid').innerHTML = p.schedule.map(day => {
        const dayTotal = day.daftarMenu.reduce((a, m) => a + m.makanan.harga * ppl, 0);
        const slots = day.daftarMenu.map(slot => {
            const f = slot.makanan, locked = slot.isLocked;
            const list = foods.filter(x => x.kategori === slot.kategori);
            if (!list.some(x => x.id === f.id)) list.unshift(f);
            const opts = list.map(x => `<option value="${esc(x.id)}" ${x.id === f.id ? 'selected' : ''}>${esc(x.nama)} (${rp(x.harga)})</option>`).join('');
            const badge = f.tipe === 'beli' ? '<span class="bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded text-[10px] font-semibold">Beli</span>' : '<span class="bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded text-[10px] font-semibold">Masak</span>';
            const a = `data-day="${day.hariKe}" data-cat="${slot.kategori}"`;
            return `<div class="p-2.5 rounded-xl border ${locked ? 'border-amber-300 bg-amber-50/40' : 'border-slate-100 bg-slate-50/50'} space-y-1.5 text-xs">
                <div class="flex justify-between items-start">
                    <div class="space-y-1">
                        <div class="flex items-center space-x-1.5"><span class="font-bold text-slate-400 uppercase text-[10px]">${slot.kategori}</span>${badge}</div>
                        <p class="font-semibold text-slate-800">${esc(f.nama)}</p>
                        <p class="text-slate-500 text-[11px]">${rp(f.harga * ppl)}${ppl > 1 ? ` (${ppl} porsi)` : ''}</p>
                    </div>
                    <div class="flex space-x-1 no-print">
                        <button data-act="lock" ${a} title="${locked ? 'Buka Kunci' : 'Kunci Menu'}" class="p-1.5 rounded-lg ${locked ? 'bg-amber-500 text-white' : 'bg-slate-200 text-slate-600 hover:bg-slate-300'}"><i class="fa-solid ${locked ? 'fa-lock' : 'fa-lock-open'}"></i></button>
                        <button data-act="swap" ${a} ${locked ? 'disabled' : ''} title="${locked ? 'Menu terkunci' : 'Tukar Menu'}" class="p-1.5 rounded-lg bg-slate-200 text-slate-600 ${locked ? 'opacity-40 cursor-not-allowed' : 'hover:bg-emerald-600 hover:text-white'} transition"><i class="fa-solid fa-rotate"></i></button>
                    </div>
                </div>
                <select data-act="pick" ${a} ${locked ? 'disabled' : ''} class="no-print w-full text-[11px] rounded-lg border border-slate-200 bg-white px-2 py-1">${opts}</select>
            </div>`;
        }).join('');
        return `<div class="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 card-print space-y-3">
            <div class="flex justify-between items-center border-b pb-2"><span class="font-bold text-slate-800 text-sm">Hari Ke-${day.hariKe}</span>
            <span class="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2.5 py-1 rounded-full">Total: ${rp(dayTotal)}</span></div>
            <div class="space-y-2.5">${slots}</div></div>`;
    }).join('');
}

function findSlot(el) {
    const day = currentPlan.schedule.find(d => d.hariKe === +el.dataset.day);
    return day && day.daftarMenu.find(m => m.kategori === el.dataset.cat);
}
function onPlanAction(e) {
    const el = e.target.closest('[data-act]'); if (!el || !currentPlan) return;
    const slot = findSlot(el); if (!slot) return;
    const act = el.dataset.act;
    if (act === 'lock' && e.type === 'click') { slot.isLocked = !slot.isLocked; savePlanState(); renderPlan(); showToast(slot.isLocked ? 'Menu dikunci!' : 'Kunci menu dibuka!'); }
    if (act === 'swap' && e.type === 'click' && !slot.isLocked) {
        const pool = getPool(slot.kategori, currentPlan.tipeMakanan, slot.makanan.id);
        if (!pool.length) return showToast('Tidak ada menu alternatif.', true);
        const mb = currentPlan.budgetTotal / currentPlan.jumlahHari / currentPlan.frekuensiMakan / (currentPlan.orang || 1);
        const cheap = pool.filter(f => f.harga <= mb * 1.25);
        slot.makanan = rand(cheap.length ? cheap : pool); recalc(); renderPlan(); showToast('Menu berhasil ditukar!');
    }
    if (act === 'pick' && e.type === 'change') {
        const f = foods.find(x => x.id === el.value); if (!f) return;
        slot.makanan = f; recalc(); renderPlan(); showToast('Menu diganti!');
    }
}

// ---------- RIWAYAT RENCANA ----------
function savePlan() {
    if (!currentPlan) return;
    const name = prompt('Nama rencana:', `Rencana ${new Date().toLocaleDateString('id-ID')}`);
    if (!name || !name.trim()) return;
    const h = read(K('history'), []);
    h.unshift({ id: Date.now(), name: name.trim().slice(0, 60), date: new Date().toISOString(), plan: currentPlan });
    write(K('history'), h.slice(0, 20)); renderHistory(); showToast('Rencana disimpan ke riwayat!');
}
function renderHistory() {
    const h = read(K('history'), []), box = $('history-list');
    box.innerHTML = h.length ? h.map(x => `<div class="flex items-center justify-between bg-white border border-slate-100 rounded-xl p-3 text-xs">
        <div><p class="font-semibold text-slate-800">${esc(x.name)}</p><p class="text-slate-500">${new Date(x.date).toLocaleDateString('id-ID')} · ${x.plan.jumlahHari} hari · ${rp(x.plan.totalPengeluaran)}</p></div>
        <div class="space-x-2"><button data-hid="${x.id}" data-hact="load" class="text-emerald-600 font-semibold hover:underline">Buka</button><button data-hid="${x.id}" data-hact="del" class="text-rose-500 hover:underline">Hapus</button></div></div>`).join('')
        : '<p class="text-xs text-slate-400">Belum ada rencana tersimpan.</p>';
}
function onHistoryAction(e) {
    const b = e.target.closest('[data-hid]'); if (!b) return;
    const h = read(K('history'), []), item = h.find(x => String(x.id) === b.dataset.hid); if (!item) return;
    if (b.dataset.hact === 'del') { write(K('history'), h.filter(x => x !== item)); renderHistory(); return showToast('Riwayat dihapus'); }
    currentPlan = JSON.parse(JSON.stringify(item.plan));
    $('input-budget').value = currentPlan.budgetTotal; $('input-days').value = currentPlan.jumlahHari;
    $('input-meals').value = currentPlan.frekuensiMakan; $('input-type').value = currentPlan.tipeMakanan; $('input-people').value = currentPlan.orang || 1;
    savePlanState(); pruneChecked(); renderPlan(); window.scrollTo({ top: 0, behavior: 'smooth' }); showToast('Rencana dibuka!');
}

// ---------- BELANJA ----------
function buildShopping() {
    const map = {};
    (currentPlan ? currentPlan.schedule : []).forEach(d => d.daftarMenu.forEach(s => {
        if (s.makanan.tipe === 'masak') (s.makanan.bahan || []).forEach(b => {
            const name = b.trim(), key = name.toLowerCase(); if (!name) return;
            (map[key] = map[key] || { name, count: 0 }).count++;
        });
    }));
    return map;
}
function pruneChecked() {
    const keys = buildShopping(); let ch = false;
    Object.keys(checkedShoppingItems).forEach(k => { if (!keys[k]) { delete checkedShoppingItems[k]; ch = true; } });
    if (ch || currentUser) write(K('checked'), checkedShoppingItems);
}
function renderShoppingList() {
    const c = $('shopping-list-container');
    if (!currentPlan) { c.innerHTML = '<p class="text-xs text-slate-400">Belum ada rencana makan yang dibuat.</p>'; return; }
    const items = Object.entries(buildShopping()).sort((a, b) => a[0].localeCompare(b[0]));
    if (!items.length) { c.innerHTML = '<p class="text-xs text-slate-400 py-4 text-center">Tidak ada bahan masakan (semua menu bertipe Beli Jadi atau tanpa daftar bahan).</p>'; return; }
    c.innerHTML = items.map(([key, it]) => {
        const on = !!checkedShoppingItems[key];
        return `<label class="flex items-center space-x-3 p-3 rounded-xl border border-slate-100 cursor-pointer text-xs ${on ? 'line-through text-slate-400 bg-slate-100' : 'bg-slate-50/50 text-slate-800'}">
            <input type="checkbox" data-key="${esc(key)}" ${on ? 'checked' : ''} class="w-4 h-4 text-emerald-600 rounded">
            <span class="font-medium flex-1">${esc(it.name)}</span><span class="text-slate-400">dipakai ${it.count}x</span></label>`;
    }).join('');
}
function resetShoppingChecklist() { checkedShoppingItems = {}; write(K('checked'), {}); renderShoppingList(); showToast('Centang belanja berhasil direset!'); }

// ---------- KATALOG ----------
function renderCatalog() {
    const q = $('catalog-search').value.toLowerCase(), cat = $('catalog-filter').value;
    const list = foods.filter(f => f.nama.toLowerCase().includes(q) && (cat === 'semua' || f.kategori === cat));
    $('catalog-table-body').innerHTML = list.length ? list.map(f => `<tr class="hover:bg-slate-50 transition">
        <td class="p-3 font-semibold text-slate-800">${esc(f.nama)}</td><td class="p-3 capitalize">${esc(f.kategori)}</td>
        <td class="p-3"><span class="px-2 py-0.5 rounded text-[10px] font-semibold ${f.tipe === 'beli' ? 'bg-blue-50 text-blue-600' : 'bg-emerald-50 text-emerald-600'}">${f.tipe === 'beli' ? 'Beli' : 'Masak'}</span></td>
        <td class="p-3 font-medium">${rp(f.harga)}</td>
        <td class="p-3 text-slate-500 max-w-xs truncate">${f.bahan && f.bahan.length ? esc(f.bahan.join(', ')) : '-'}</td>
        <td class="p-3 text-right space-x-2"><button data-cact="edit" data-id="${esc(f.id)}" class="text-slate-400 hover:text-emerald-600"><i class="fa-solid fa-pen-to-square"></i></button>
        <button data-cact="del" data-id="${esc(f.id)}" class="text-slate-400 hover:text-rose-600"><i class="fa-solid fa-trash"></i></button></td></tr>`).join('')
        : '<tr><td colspan="6" class="p-6 text-center text-slate-400">Tidak ada menu. Tambahkan menu baru atau impor katalog.</td></tr>';
}
function openFoodModal(id) {
    $('modal-food').classList.remove('hidden');
    const f = id && foods.find(x => x.id === id);
    $('modal-food-title').textContent = f ? 'Edit Menu Makanan' : 'Tambah Menu Makanan';
    $('form-food').reset(); $('food-id').value = f ? f.id : '';
    if (f) { $('food-nama').value = f.nama; $('food-kategori').value = f.kategori; $('food-tipe').value = f.tipe; $('food-harga').value = f.harga; $('food-bahan').value = (f.bahan || []).join(', '); }
}
const closeFoodModal = () => $('modal-food').classList.add('hidden');
function saveFood(e) {
    e.preventDefault();
    const id = $('food-id').value, nama = $('food-nama').value.trim(), harga = parseFloat($('food-harga').value);
    if (!nama || !(harga > 0)) return showToast('Nama dan harga wajib diisi dengan benar', true);
    const item = { id: id || 'f_' + Date.now(), nama, kategori: $('food-kategori').value, tipe: $('food-tipe').value, harga,
        bahan: $('food-bahan').value.split(',').map(b => b.trim()).filter(Boolean) };
    const i = foods.findIndex(f => f.id === id);
    if (i !== -1) foods[i] = item; else foods.push(item);
    saveFoods(); closeFoodModal(); renderCatalog(); showToast('Data menu berhasil disimpan!');
}
function deleteFood(id) {
    if (!confirm('Apakah kamu yakin ingin menghapus menu ini dari katalog?')) return;
    foods = foods.filter(f => f.id !== id); saveFoods(); renderCatalog(); showToast('Menu berhasil dihapus!');
}
function exportCatalog() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(foods, null, 2)], { type: 'application/json' }));
    a.download = 'katalog-hematbite.json'; a.click(); URL.revokeObjectURL(a.href);
}
function importCatalog(e) {
    const file = e.target.files[0]; if (!file) return;
    const r = new FileReader();
    r.onload = () => {
        try {
            const data = JSON.parse(r.result); if (!Array.isArray(data)) throw 0;
            const clean = data.filter(f => f && f.nama && f.harga > 0 && CATS.includes(f.kategori) && ['beli', 'masak'].includes(f.tipe))
                .map((f, i) => ({ id: String(f.id || 'imp_' + Date.now() + i).replace(/[^\w-]/g, ''), nama: String(f.nama).slice(0, 80), kategori: f.kategori, tipe: f.tipe, harga: +f.harga,
                    bahan: Array.isArray(f.bahan) ? f.bahan.map(String) : [] }));
            if (!clean.length) throw 0;
            if (!confirm(`Ganti katalog dengan ${clean.length} menu dari file?`)) return;
            foods = clean; saveFoods(); renderCatalog(); showToast('Katalog berhasil diimpor!');
        } catch { showToast('File katalog tidak valid', true); }
    };
    r.readAsText(file); e.target.value = '';
}

// ---------- EXPORT WA ----------
function exportWhatsApp() {
    if (!currentPlan) return;
    const ppl = currentPlan.orang || 1;
    let t = `*🍱 RENCANA MENU MAKAN - HEMATBITE*\nTarget Budget: ${rp(currentPlan.budgetTotal)}\nEstimasi Pengeluaran: ${rp(currentPlan.totalPengeluaran)}${ppl > 1 ? ` (${ppl} orang)` : ''}\n\n`;
    currentPlan.schedule.forEach(d => {
        t += `*Hari ${d.hariKe}:*\n`;
        d.daftarMenu.forEach(s => { t += `- ${s.kategori.toUpperCase()}: ${s.makanan.nama} (${rp(s.makanan.harga * ppl)})\n`; });
        t += '\n';
    });
    window.open(`https://wa.me/?text=${encodeURIComponent(t + '_Dibuat otomatis via HematBite App_')}`, '_blank');
}

// ---------- TOAST ----------
function showToast(msg, isErr) {
    const t = $('toast');
    $('toast-msg').textContent = msg;
    $('toast-icon').className = isErr ? 'fa-solid fa-circle-exclamation text-rose-400' : 'fa-solid fa-circle-check text-emerald-400';
    t.classList.remove('translate-y-20', 'opacity-0');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('translate-y-20', 'opacity-0'), 3000);
}

// ---------- INIT (satu kali) ----------
document.addEventListener('DOMContentLoaded', () => {
    $('plan-grid').addEventListener('click', onPlanAction);
    $('plan-grid').addEventListener('change', onPlanAction);
    $('history-list').addEventListener('click', onHistoryAction);
    $('shopping-list-container').addEventListener('change', e => {
        const k = e.target.dataset.key; if (!k) return;
        checkedShoppingItems[k] = e.target.checked; write(K('checked'), checkedShoppingItems); renderShoppingList();
    });
    $('catalog-table-body').addEventListener('click', e => {
        const b = e.target.closest('[data-cact]'); if (!b) return;
        b.dataset.cact === 'edit' ? openFoodModal(b.dataset.id) : deleteFood(b.dataset.id);
    });
    $('modal-food').addEventListener('click', e => { if (e.target === $('modal-food')) closeFoodModal(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeFoodModal(); });
    checkAuth();
});

// Dipakai unit test bawaan (tests/*.js)
function pickRandomFood(category, typeFilter, targetBudget) {
    let filtered = foods.filter(f => {
        const matchCat = f.kategori === category || (category === "malam" && f.kategori === "siang");
        const matchType = typeFilter === "semua" || f.tipe === typeFilter;
        return matchCat && matchType;
    });

    if (filtered.length === 0) {
        filtered = foods.filter(f => typeFilter === "semua" || f.tipe === typeFilter);
    }

    let withinBudget = filtered.filter(f => f.harga <= targetBudget * 1.25);
    let pool = withinBudget.length > 0 ? withinBudget : filtered;

    if (pool.length === 0) pool = foods;

    return pool[Math.floor(Math.random() * pool.length)];
}
