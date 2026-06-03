import { supabase } from '../database/supabase.js';

let listProduk = [];
let riwayatTransaksi = [];

// Realtime Clock Loop
function updateJam() {
    const now = new Date();
    const jamEl = document.getElementById('jam');
    if (jamEl) {
        jamEl.innerHTML = `<i class="fa-regular fa-clock"></i> ${now.toLocaleTimeString('id-ID')} WIB`;
    }
}
setInterval(updateJam, 1000); 
updateJam();

// Theme Controller
window.toggleTheme = function() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const targetTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', targetTheme);
    localStorage.setItem('kantin_tema', targetTheme);
    const icon = document.querySelector('.theme-toggle i');
    if (icon) {
        icon.className = targetTheme === 'dark' ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
    }
};

const savedTheme = localStorage.getItem('kantin_tema') || 'vintage';
document.documentElement.setAttribute('data-theme', savedTheme);

// Navigation Menu Switcher
window.switchPage = function(pageId) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.menu button').forEach(b => b.classList.remove('active'));
    
    const pageEl = document.getElementById(pageId);
    const btnEl = document.getElementById(`btn-${pageEl.id}`);
    if (pageEl) pageEl.classList.add('active');
    if (btnEl) btnEl.classList.add('active');
    
    const titles = { 'dashboard': 'Ringkasan Data Analitik', 'produk': 'Manajemen Master Data Inventori', 'riwayat': 'Log Auditing Keuangan & Transaksi' };
    document.getElementById('page-title').innerText = titles[pageId] || '';

    if(pageId === 'dashboard') memuatDashboardData();
    if(pageId === 'produk') memuatDaftarProduk();
    if(pageId === 'riwayat') memuatDaftarRiwayat();
};

window.generateRandomBarcode = function() {
    document.getElementById('prod-barcode').value = Math.floor(100000 + Math.random() * 900000);
};

// --- DATA INITIALIZATION ---
async function fetchData() {
    try {
        const { data: prodData, error: prodErr } = await supabase.from('produk').select('*').order('nama', { ascending: true });
        if (prodErr) throw prodErr;
        listProduk = prodData || [];

        const { data: trData, error: trErr } = await supabase.from('riwayat_transaksi').select('*').order('created_at', { ascending: false });
        if (trErr) throw trErr;
        riwayatTransaksi = trData || [];
    } catch (e) {
        console.error('Error fetching data from Supabase:', e);
    }
}

// --- DASHBOARD ANALYTICS LOGIC ---
async function memuatDashboardData() {
    await fetchData();
    document.getElementById('lbl-total-produk').innerText = listProduk.length;
    document.getElementById('lbl-total-transaksi').innerText = riwayatTransaksi.length;
    
    let totalOmset = riwayatTransaksi.reduce((acc, curr) => acc + curr.total, 0);
    document.getElementById('lbl-total-pendapatan').innerText = 'Rp ' + totalOmset.toLocaleString('id-ID');

    // Hitung Kuantitas Item Kritis (< 10)
    let itemKritis = listProduk.filter(p => p.stok < 10);
    document.getElementById('lbl-stok-kritis').innerText = itemKritis.length;

    // Render Ringkasan Tabel Kritis di Dashboard
    const tbodyKritis = document.getElementById('dash-stok-kritis-body');
    tbodyKritis.innerHTML = '';
    if(itemKritis.length === 0) {
        tbodyKritis.innerHTML = `<tr><td colspan="3" style="text-align:center; color:#10b981;">Aman. Semua kuantitas stok terpenuhi.</td></tr>`;
    } else {
        itemKritis.slice(0, 5).forEach(item => {
            tbodyKritis.innerHTML += `<tr><td><strong>${item.nama}</strong></td><td><code>${item.barcode}</code></td><td><span class="badge badge-danger">${item.stok} unit</span></td></tr>`;
        });
    }

    // Hitung Produk Terlaris
    let salesMap = {};
    riwayatTransaksi.forEach(trx => {
        let items = trx.item_string.split(', ');
        items.forEach(itStr => {
            let match = itStr.match(/(.+)\s\((\d+)x\)/);
            if(match) {
                let namaBarang = match[1].trim();
                let kuantitas = parseInt(match[2]);
                salesMap[namaBarang] = (salesMap[namaBarang] || 0) + kuantitas;
            }
        });
    });

    let sortedSales = Object.keys(salesMap).map(key => ({ nama: key, qty: salesMap[key] })).sort((a,b) => b.qty - a.qty);
    
    const tbodyLaris = document.getElementById('dash-terlaris-body');
    tbodyLaris.innerHTML = '';
    if(sortedSales.length === 0) {
        tbodyLaris.innerHTML = `<tr><td colspan="2" style="text-align:center; color:#64748b;">Belum ada record data transaksi terjual.</td></tr>`;
    } else {
        sortedSales.slice(0, 3).forEach(item => {
            tbodyLaris.innerHTML += `<tr><td><strong>${item.nama}</strong></td><td><span class="badge badge-success">${item.qty} Pcs Terjual</span></td></tr>`;
        });
    }
}

// --- INVENTORY MANAGEMENT LOGIC (CRUD) ---
async function memuatDaftarProduk() {
    await fetchData();
    const tbody = document.getElementById('list-produk-table');
    const keyword = document.getElementById('search-produk').value.toLowerCase();
    tbody.innerHTML = '';
    
    let filteredProduk = listProduk.filter(p => p.nama.toLowerCase().includes(keyword) || p.barcode.includes(keyword));

    filteredProduk.forEach((item, idx) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${idx + 1}</td>
            <td class="barcode-container">
                <canvas id="canvas-${item.id}"></canvas>
                <button class="btn-download" onclick="downloadBarcodeImage('canvas-${item.id}', '${item.barcode}')"><i class="fa-solid fa-download"></i> Unduh PNG</button>
            </td>
            <td><strong>${item.nama}</strong></td>
            <td>Rp ${item.harga.toLocaleString('id-ID')}</td>
            <td>
                <span class="badge ${item.stok < 10 ? 'badge-danger' : 'badge-success'}">${item.stok} unit tersedia</span>
            </td>
            <td>
                <button class="btn-tbl btn-stok" onclick="ubahAksiStok(${item.id})"><i class="fa-solid fa-plus-circle"></i> Stok</button>
                <button class="btn-tbl btn-edit" onclick="setFormEdit(${item.id})"><i class="fa-solid fa-edit"></i></button>
                <button class="btn-tbl btn-delete" onclick="hapusProduk(${item.id})"><i class="fa-solid fa-trash"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
        JsBarcode(`#canvas-${item.id}`, item.barcode, { format: "CODE128", height: 25, width: 1.5, displayValue: true, fontSize: 10 });
    });
}

window.downloadBarcodeImage = function(canvasId, barcodeNum) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const imageURL = canvas.toDataURL("image/png");
    const link = document.createElement('a');
    link.download = `Barcode-${barcodeNum}.png`;
    link.href = imageURL;
    link.click();
};

window.aksiSimpanProduk = async function() {
    const nama = document.getElementById('prod-nama').value.trim();
    const harga = parseInt(document.getElementById('prod-harga').value);
    const stok = parseInt(document.getElementById('prod-stok').value);
    const barcode = document.getElementById('prod-barcode').value.trim();
    const editId = document.getElementById('edit-id').value;

    // Validasi lengkap
    if (!nama || isNaN(harga) || isNaN(stok) || !barcode) {
        return Swal.fire('Gagal', 'Lengkapi seluruh field input data terlebih dahulu!', 'error');
    }

    try {
        if (editId === "") {
            // Cek barcode duplikat
            const { data: existing, error: checkErr } = await supabase
                .from('produk')
                .select('id')
                .eq('barcode', barcode);

            if (checkErr) throw checkErr;

            if (existing && existing.length > 0) {
                return Swal.fire('Gagal', 'ID Barcode sudah digunakan produk lain!', 'warning');
            }

            // Insert produk baru
            const { data: inserted, error: insertErr } = await supabase
                .from('produk')
                .insert([{ nama, harga, stok, barcode }])
                .select(); // <-- PENTING: tambahkan .select() agar data kembali

            if (insertErr) throw insertErr;

            // Tambahkan langsung ke array lokal tanpa fetch ulang
            if (inserted && inserted.length > 0) {
                listProduk.push(inserted[0]);
            }

            Swal.fire('Sukses!', `Produk "${nama}" berhasil ditambahkan ke inventori!`, 'success');

        } else {
            const { error: updateErr } = await supabase
                .from('produk')
                .update({ nama, harga, stok, barcode })
                .eq('id', editId);

            if (updateErr) throw updateErr;

            // Update array lokal
            const idx = listProduk.findIndex(p => p.id == editId);
            if (idx !== -1) {
                listProduk[idx] = { ...listProduk[idx], nama, harga, stok, barcode };
            }

            Swal.fire('Sukses!', 'Perubahan data produk berhasil disimpan!', 'success');
        }

        resetFormProduk();
        memuatDaftarProduk(); // Render ulang tabel

    } catch (e) {
        console.error('Error simpan produk:', e);
        Swal.fire('Error', e.message || 'Terjadi kesalahan, cek console.', 'error');
    }
};

window.setFormEdit = function(id) {
    const item = listProduk.find(p => p.id === id);
    if (!item) return;
    document.getElementById('form-title').innerHTML = `<i class="fa-solid fa-edit"></i> Ubah Detail Data Produk`;
    document.getElementById('edit-id').value = item.id;
    document.getElementById('prod-nama').value = item.nama;
    document.getElementById('prod-harga').value = item.harga;
    document.getElementById('prod-stok').value = item.stok;
    document.getElementById('prod-barcode').value = item.barcode;
    document.getElementById('btn-batal-edit').style.display = 'inline-block';
    document.getElementById('btn-simpan-produk').innerHTML = `<i class="fa-solid fa-check"></i> Terapkan Perubahan`;
};

window.ubahAksiStok = function(id) {
    const item = listProduk.find(p => p.id === id);
    if (!item) return;
    Swal.fire({
        title: `Restock - ${item.nama}`,
        input: 'number',
        inputPlaceholder: 'Masukkan kuantitas kupon pasokan...',
        showCancelButton: true,
        confirmButtonText: 'Tambah Unit',
        preConfirm: (v) => { if(!v || parseInt(v) <= 0) Swal.showValidationMessage('Angka tidak valid!'); return parseInt(v); }
    }).then(async (res) => {
        if(res.isConfirmed) {
            try {
                const { error } = await supabase.from('produk').update({ stok: item.stok + res.value }).eq('id', id);
                if (error) throw error;
                memuatDaftarProduk();
                Swal.fire('Berhasil', 'Kuantitas gudang ditambahkan!', 'success');
            } catch(e) {
                Swal.fire('Error', e.message, 'error');
            }
        }
    });
};

window.hapusProduk = function(id) {
    const item = listProduk.find(p => p.id === id);
    if (!item) return;
    Swal.fire({
        title: 'Hapus Item?',
        text: `Hapus "${item.nama}" dari katalog data master?`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        confirmButtonText: 'Ya, Eksekusi'
    }).then(async (r) => {
        if (r.isConfirmed) {
            try {
                const { error } = await supabase.from('produk').delete().eq('id', id);
                if (error) throw error;
                memuatDaftarProduk();
                Swal.fire('Sukses', 'Terhapus.', 'success');
            } catch (e) {
                Swal.fire('Error', e.message, 'error');
            }
        }
    });
};

window.resetFormProduk = function() {
    document.getElementById('form-title').innerHTML = `<i class="fa-solid fa-plus-circle"></i> Tambah Formulir Produk Baru`;
    document.getElementById('edit-id').value = "";
    document.getElementById('prod-nama').value = "";
    document.getElementById('prod-harga').value = "";
    document.getElementById('prod-stok').value = "";
    document.getElementById('prod-barcode').value = "";
    document.getElementById('btn-batal-edit').style.display = 'none';
    document.getElementById('btn-simpan-produk').innerHTML = `<i class="fa-solid fa-save"></i> Simpan Produk`;
};

// --- TRANSACTION AUDITING & VOID SYSTEM ---
async function memuatDaftarRiwayat() {
    await fetchData();
    const tbody = document.getElementById('list-riwayat-table');
    const filter = document.getElementById('filter-metode').value;
    tbody.innerHTML = '';
    
    let filteredHistory = [...riwayatTransaksi];

    if(filter !== 'SEMUA') {
        filteredHistory = filteredHistory.filter(r => r.metode === filter);
    }

    if(filteredHistory.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#64748b;">Belum terdapat history log transaksi terdokumentasi.</td></tr>`;
        return;
    }

    filteredHistory.forEach((item) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${item.waktu}</td>
            <td><code>#${item.id}</code></td>
            <td style="font-size:13px; max-width:350px; white-space: normal; word-wrap: break-word;">${item.item_string}</td>
            <td><strong>Rp ${item.total.toLocaleString('id-ID')}</strong></td>
            <td><span class="badge ${item.metode === 'QRIS' ? 'badge-info':'badge-success'}">${item.metode}</span></td>
            <td>${item.otoritas}</td>
            <td>
                <button class="btn-tbl btn-delete" style="padding: 5px 10px; font-size:12px;" onclick="batalAksiVoidTransaksi('${item.id}')" title="Batalkan Nota & Kembalikan Stok"><i class="fa-solid fa-ban"></i> Void</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

window.batalAksiVoidTransaksi = function(id) {
    const targetTrx = riwayatTransaksi.find(r => r.id === id);
    if (!targetTrx) return;
    
    Swal.fire({
        title: 'Void Transaksi Ini?',
        text: `Nota #${targetTrx.id} akan dibatalkan secara permanen. Seluruh unit kuantitas barang belanjaan akan dikembalikan ke dalam stok inventori gudang!`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#ef4444',
        confirmButtonText: 'Ya, Batalkan Transaksi!'
    }).then(async (result) => {
        if (result.isConfirmed) {
            try {
                // Loop parsing item string rekapitulasi belanjaan: "Indomie Goreng (2x), Aqua (1x)"
                let items = targetTrx.item_string.split(', ');
                for (const itStr of items) {
                    let match = itStr.match(/(.+)\s\((\d+)x\)/);
                    if(match) {
                        let namaBarang = match[1].trim();
                        let qty = parseInt(match[2]);
                        
                        // Cari item barang di database utama berdasarkan nama
                        let prodItem = listProduk.find(p => p.nama === namaBarang);
                        if(prodItem) {
                            const { error } = await supabase.from('produk').update({ stok: prodItem.stok + qty }).eq('id', prodItem.id);
                            if (error) throw error;
                        }
                    }
                }
                
                // Hapus Log Riwayat
                const { error: delErr } = await supabase.from('riwayat_transaksi').delete().eq('id', id);
                if (delErr) throw delErr;
                
                await memuatDaftarRiwayat();
                Swal.fire('Transaksi Dibatalkan', 'Nota berhasil di-void dan inventori telah disesuaikan kembali.', 'success');
            } catch (e) {
                Swal.fire('Error', e.message, 'error');
            }
        }
    });
};

// Logout Handler
const logoutBtn = document.getElementById('btn-logout');
if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
        await supabase.auth.signOut();
        window.location.replace('../login/login.html');
    });
}

// Inisialisasi awal sewaktu boot-up
window.onload = () => {
    memuatDashboardData();
};
// Bind to global search input element directly as standard callback
document.getElementById('search-produk').addEventListener('input', memuatDaftarProduk);
window.switchPage = switchPage;
window.memuatDaftarProduk = memuatDaftarProduk;
window.memuatDaftarRiwayat = memuatDaftarRiwayat;
window.memuatDashboardData = memuatDashboardData;
window.resetFormProduk = resetFormProduk;
window.aksiSimpanProduk = aksiSimpanProduk;
window.setFormEdit = setFormEdit;
window.ubahAksiStok = ubahAksiStok;
window.hapusProduk = hapusProduk;
window.batalAksiVoidTransaksi = batalAksiVoidTransaksi;
window.toggleTheme = toggleTheme;
window.switchPage = switchPage;
window.downloadBarcodeImage = downloadBarcodeImage;
window.generateRandomBarcode = generateRandomBarcode;
