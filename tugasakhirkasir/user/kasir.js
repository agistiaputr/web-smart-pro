import { supabase } from '../database/supabase.js';

let listProduk = [];
let keranjangBelanja = [];
let metodePembayaranAktif = 'CASH';
let nilaiFinansial = { subtotal: 0, diskon: 0, pajak: 0, grandTotal: 0 };
let riwayatNotaGlobal = [];

// Realtime Clock Loop
function updateJam() {
    const now = new Date();
    const jamEl = document.getElementById('jam');
    if (jamEl) {
        jamEl.innerHTML = `<i class="fa-regular fa-clock" style="color:var(--accent);"></i> ${now.toLocaleTimeString('id-ID')} WIB`;
    }
}
setInterval(updateJam, 1000); 
updateJam();

// Theme Controller
window.toggleTheme = function() {
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
    const targetTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', targetTheme);
    localStorage.setItem('kantin_tema', targetTheme);
};

const savedTheme = localStorage.getItem('kantin_tema') || 'vintage';
document.documentElement.setAttribute('data-theme', savedTheme);

// Navigation / Tabs
window.switchTab = function(tabId) {
    document.getElementById('content-keranjang').style.display = 'none';
    document.getElementById('content-riwayat').style.display = 'none';
    document.getElementById('tab-keranjang-btn').classList.remove('active');
    document.getElementById('tab-riwayat-btn').classList.remove('active');
    
    if(tabId === 'keranjang') {
        document.getElementById('content-keranjang').style.display = 'block';
        document.getElementById('tab-keranjang-btn').classList.add('active');
    } else if(tabId === 'riwayat') {
        document.getElementById('content-riwayat').style.display = 'block';
        document.getElementById('tab-riwayat-btn').classList.add('active');
        memuatRiwayatInternalKasir();
    }
};

// Fetch product data from Supabase
async function loadDataProduk() {
    try {
        const { data, error } = await supabase.from('produk').select('*').order('nama', { ascending: true });
        if (error) throw error;
        listProduk = data || [];
        memuatOpsiPilihanBarang();
    } catch (e) {
        console.error('Error loading products:', e);
    }
}

function memuatOpsiPilihanBarang() {
    const select = document.getElementById('dropdown-barang');
    if(!select) return;
    select.innerHTML = '<option value="">-- Pilih Barang --</option>';
    listProduk.forEach(item => {
        select.innerHTML += `<option value="${item.barcode}">${item.nama} - Rp ${item.harga.toLocaleString('id-ID')} (Stok: ${item.stok})</option>`;
    });
}

window.sinkronisasiPilihanBarang = function() {
    document.getElementById('scan-barcode').value = document.getElementById('dropdown-barang').value;
};

// Handle scanner or keypress
function handleBarcodeEnter(e) {
    if (e.key === 'Enter') tambahItemKeKeranjang();
}

window.tambahItemKeKeranjang = function() {
    const barcode = document.getElementById('scan-barcode').value.trim();
    const kuantitas = parseInt(document.getElementById('input-jumlah').value);
    
    if(!barcode || isNaN(kuantitas) || kuantitas <= 0) return;
    const targetBarang = listProduk.find(p => p.barcode === barcode);

    if(!targetBarang) return Swal.fire('Error', 'Barcode barang tidak valid!', 'error');
    if(kuantitas > targetBarang.stok) return Swal.fire('Stok Kurang', `Sisa stok gudang hanya ${targetBarang.stok} unit!`, 'warning');

    const isiKeranjangIndex = keranjangBelanja.findIndex(item => item.barcode === barcode);
    
    if(isiKeranjangIndex > -1) {
        if((keranjangBelanja[isiKeranjangIndex].jumlah + kuantitas) > targetBarang.stok) {
            return Swal.fire('Batas Stok', 'Jumlah dalam keranjang melebihi batas stok toko!', 'warning');
        }
        keranjangBelanja[isiKeranjangIndex].jumlah += kuantitas;
        keranjangBelanja[isiKeranjangIndex].subtotal = keranjangBelanja[isiKeranjangIndex].jumlah * targetBarang.harga;
    } else {
        keranjangBelanja.push({
            barcode: targetBarang.barcode, nama: targetBarang.nama, harga: targetBarang.harga, jumlah: kuantitas, subtotal: kuantitas * targetBarang.harga
        });
    }

    document.getElementById('scan-barcode').value = '';
    document.getElementById('dropdown-barang').value = '';
    document.getElementById('input-jumlah').value = '1';
    renderTabelKeranjang();
};

window.hapusItemKeranjang = function(index) {
    keranjangBelanja.splice(index, 1);
    renderTabelKeranjang();
};

window.editKuantitasKeranjang = function(index) {
    const item = keranjangBelanja[index];
    const originalProd = listProduk.find(p => p.barcode === item.barcode);

    Swal.fire({
        title: 'Ubah Kuantitas Item',
        input: 'number',
        inputValue: item.jumlah,
        showCancelButton: true,
        preConfirm: (value) => {
            let newQty = parseInt(value);
            if(!value || isNaN(newQty) || newQty <= 0) Swal.showValidationMessage('Masukkan jumlah valid!');
            if(newQty > originalProd.stok) Swal.showValidationMessage(`Maksimal stok adalah ${originalProd.stok} unit.`);
            return newQty;
        }
    }).then((result) => {
        if(result.isConfirmed) {
            keranjangBelanja[index].jumlah = result.value;
            keranjangBelanja[index].subtotal = result.value * item.harga;
            renderTabelKeranjang();
        }
    });
};

function renderTabelKeranjang() {
    const tbody = document.getElementById('cart-table-body');
    tbody.innerHTML = '';
    
    let totalGross = 0;
    
    keranjangBelanja.forEach((item, idx) => {
        totalGross += item.subtotal;
        tbody.innerHTML += `
            <tr>
                <td>${idx + 1}</td>
                <td><strong>${item.nama}</strong><br><small style="color:var(--text-muted)">${item.barcode}</small></td>
                <td>Rp ${item.harga.toLocaleString('id-ID')}</td>
                <td><strong>${item.jumlah}</strong> unit</td>
                <td>Rp ${item.subtotal.toLocaleString('id-ID')}</td>
                <td style="text-align:center;">
                    <button class="btn-action-tbl btn-edit" onclick="editKuantitasKeranjang(${idx})"><i class="fa-solid fa-pen"></i></button>
                    <button class="btn-action-tbl btn-delete" onclick="hapusItemKeranjang(${idx})"><i class="fa-solid fa-trash"></i></button>
                </td>
            </tr>
        `;
    });

    nilaiFinansial.subtotal = totalGross;

    // --- LOGIKA DISKON YANG BENAR SESUAI PERINTAH ---
    // Diskon 10% HANYA jika total >= Rp 100.000. Selain itu, diskon = 0.
    if (totalGross >= 100000) {
        nilaiFinansial.diskon = totalGross * 0.10; 
    } else {
        nilaiFinansial.diskon = 0;
    }
    // ------------------------------------------------

    nilaiFinansial.pajak = (totalGross - nilaiFinansial.diskon) * 0.11;
    nilaiFinansial.grandTotal = (nilaiFinansial.subtotal - nilaiFinansial.diskon) + nilaiFinansial.pajak;

    document.getElementById('lbl-cart-items').innerText = `${keranjangBelanja.length} Jenis`;
    document.getElementById('lbl-cart-subtotal').innerText = `Rp ${nilaiFinansial.subtotal.toLocaleString('id-ID')}`;
    document.getElementById('lbl-cart-total').innerText = `Rp ${nilaiFinansial.grandTotal.toLocaleString('id-ID')}`;

    document.getElementById('bill-subtotal').innerText = `Rp ${nilaiFinansial.subtotal.toLocaleString('id-ID')}`;
    document.getElementById('bill-diskon').innerText = `- Rp ${nilaiFinansial.diskon.toLocaleString('id-ID')}`;
    document.getElementById('bill-pajak').innerText = `Rp ${nilaiFinansial.pajak.toLocaleString('id-ID')}`;
    document.getElementById('checkout-grand-total').innerText = `Rp ${Math.round(nilaiFinansial.grandTotal).toLocaleString('id-ID')}`;
    
    hitungKembalianOtomatis();
}

window.setPaymentMethod = function(method) {
    metodePembayaranAktif = method;
    
    document.querySelectorAll('.btn-method').forEach(btn => btn.classList.remove('active'));
    if(method === 'CASH') document.getElementById('method-cash').classList.add('active');
    if(method === 'QRIS') document.getElementById('method-qris').classList.add('active');
    if(method === 'TRANSFER') document.getElementById('method-trf').classList.add('active');
    if(method === 'E-WALLET') document.getElementById('method-ewallet').classList.add('active');

    const cashFields = document.getElementById('cash-payment-fields');
    if(method === 'CASH') {
        cashFields.style.display = 'flex';
    } else {
        cashFields.style.display = 'none';
    }
};

function hitungKembalianOtomatis() {
    const uangBayar = parseInt(document.getElementById('input-uang-bayar').value) || 0;
    const sisa = uangBayar - nilaiFinansial.grandTotal;
    const lbl = document.getElementById('lbl-uang-kembalian');
    
    if(sisa >= 0) {
        lbl.innerText = `Rp ${Math.round(sisa).toLocaleString('id-ID')}`;
        lbl.style.color = '#276749';
    } else {
        lbl.innerText = `- Rp ${Math.abs(Math.round(sisa)).toLocaleString('id-ID')}`;
        lbl.style.color = '#9b2c2c';
    }
}

window.prosesFinalisasiPembayaran = function() {
    if(keranjangBelanja.length === 0) return Swal.fire('Keranjang Kosong', 'Silakan masukkan item belanja terlebih dahulu!', 'warning');

    if(metodePembayaranAktif === 'CASH') {
        const uangBayar = parseInt(document.getElementById('input-uang-bayar').value) || 0;
        if(uangBayar < nilaiFinansial.grandTotal) return Swal.fire('Uang Kurang', 'Nominal uang pembayaran tunai belum mencukupi tagihan!', 'error');
        
        bukaStrukBelanjaFinal();
    } else if(metodePembayaranAktif === 'QRIS') {
        document.getElementById('qris-total-lbl').innerText = `Rp ${Math.round(nilaiFinansial.grandTotal).toLocaleString('id-ID')}`;
        document.getElementById('modal-qris').style.display = 'flex';
    } else if(metodePembayaranAktif === 'TRANSFER') {
        document.getElementById('trf-total-lbl').innerText = `Rp ${Math.round(nilaiFinansial.grandTotal).toLocaleString('id-ID')}`;
        document.getElementById('modal-transfer').style.display = 'flex';
    } else if(metodePembayaranAktif === 'E-WALLET') {
        document.getElementById('ewallet-total-lbl').innerText = `Rp ${Math.round(nilaiFinansial.grandTotal).toLocaleString('id-ID')}`;
        document.getElementById('modal-wallet').style.display = 'flex';
    }
};

window.konfirmasiMedsosLunas = function() {
    tutupModalNonCash();
    bukaStrukBelanjaFinal();
};

window.tutupModalNonCash = function() {
    document.getElementById('modal-qris').style.display = 'none';
    document.getElementById('modal-transfer').style.display = 'none';
    document.getElementById('modal-wallet').style.display = 'none';
};

async function bukaStrukBelanjaFinal() {
    const now = new Date();
    const idNota = 'SM-' + now.getTime().toString().substr(-6);
    const uangBayar = metodePembayaranAktif === 'CASH' ? parseInt(document.getElementById('input-uang-bayar').value) : nilaiFinansial.grandTotal;
    const kembalian = uangBayar - nilaiFinansial.grandTotal;

    try {
        // Kurangi stok barang asli di Supabase
        for (const item of keranjangBelanja) {
            const prod = listProduk.find(p => p.barcode === item.barcode);
            if(prod) {
                const { error } = await supabase.from('produk').update({ stok: prod.stok - item.jumlah }).eq('id', prod.id);
                if (error) throw error;
            }
        }

        // Build item summary string
        let itemString = keranjangBelanja.map(item => `${item.nama} (${item.jumlah}x)`).join(', ');

        // Record transaction to Supabase
        const transRecord = {
            id: idNota,
            waktu: `${now.toLocaleDateString('id-ID')} ${now.toLocaleTimeString('id-ID')}`,
            item_string: itemString,
            total: Math.round(nilaiFinansial.grandTotal),
            metode: metodePembayaranAktif,
            otoritas: 'Kasir'
        };

        const { error: trxErr } = await supabase.from('riwayat_transaksi').insert([transRecord]);
        if (trxErr) throw trxErr;

        // Reload products cache
        await loadDataProduk();

        // Bangun Template Struk Kasir
        let textStruk = `
================================
         SMARTMART PRO          
   Sistem Kasir Pintar & Aman   
================================
ID Nota : ${idNota}
Kasir   : Operational User
Waktu   : ${now.toLocaleDateString('id-ID')} ${now.toLocaleTimeString('id-ID')}
--------------------------------
`;
        keranjangBelanja.forEach(item => {
            textStruk += `${item.nama.padEnd(20).substring(0,20)} x${item.jumlah}\n`;
            textStruk += `  @Rp ${item.harga.toLocaleString('id-ID').padEnd(12)} Rp ${item.subtotal.toLocaleString('id-ID')}\n`;
        });

        textStruk += `--------------------------------
Subtotal Gross : Rp ${nilaiFinansial.subtotal.toLocaleString('id-ID')}
Diskon (10%)   : -Rp ${nilaiFinansial.diskon.toLocaleString('id-ID')}
PPN Pajak(11%) : Rp ${nilaiFinansial.pajak.toLocaleString('id-ID')}
TOTAL AKHIR    : Rp ${Math.round(nilaiFinansial.grandTotal).toLocaleString('id-ID')}
--------------------------------
Metode Bayar   : ${metodePembayaranAktif}
Diterima/Bayar : Rp ${uangBayar.toLocaleString('id-ID')}
Kembalian      : Rp ${Math.round(kembalian >= 0 ? kembalian : 0).toLocaleString('id-ID')}
================================
 Terima Kasih Atas Kunjungan Anda 
       Layanan POS Real-time     
================================
`;

        document.getElementById('print-struk-text').innerHTML = `<pre>${textStruk}</pre>`;
        document.getElementById('modal-struk').style.display = 'flex';

        // Simpan data transaksi ke Riwayat local list
        riwayatNotaGlobal.push({
            jam: now.toLocaleTimeString('id-ID'),
            id: idNota,
            total: nilaiFinansial.grandTotal,
            metode: metodePembayaranAktif,
            rawText: textStruk
        });

    } catch (err) {
        Swal.fire('Error', 'Gagal memproses transaksi: ' + err.message, 'error');
    }
}

window.tutupModalStruk = function() {
    document.getElementById('modal-struk').style.display = 'none';
    keranjangBelanja = [];
    document.getElementById('input-uang-bayar').value = '';
    renderTabelKeranjang();
};

async function memuatRiwayatInternalKasir() {
    const tbody = document.getElementById('cashier-history-body');
    tbody.innerHTML = '';
    
    if(riwayatNotaGlobal.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted);">Belum ada riwayat transaksi nota untuk hari ini.</td></tr>`;
        return;
    }

    riwayatNotaGlobal.forEach((nota) => {
        tbody.innerHTML += `
            <tr>
                <td>${nota.jam}</td>
                <td><code style="font-weight:700; color:var(--accent)">${nota.id}</code></td>
                <td><strong>Rp ${Math.round(nota.total).toLocaleString('id-ID')}</strong></td>
                <td><span class="badge-metode">${nota.metode}</span></td>
                <td style="text-align:center;">
                    <button class="btn-action-tbl btn-reprint" onclick="cetakUlangNotaSpesifik('${nota.id}')"><i class="fa-solid fa-print"></i> Lihat Struk</button>
                </td>
            </tr>
        `;
    });
}

window.cetakUlangNotaSpesifik = function(idNota) {
    const nota = riwayatNotaGlobal.find(n => n.id === idNota);
    if(nota) {
        document.getElementById('print-struk-text').innerHTML = `<pre>${nota.rawText}</pre>`;
        document.getElementById('modal-struk').style.display = 'flex';
    }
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
    loadDataProduk();
};

document.getElementById('scan-barcode').addEventListener('keypress', handleBarcodeEnter);
document.getElementById('dropdown-barang').addEventListener('change', sinkronisasiPilihanBarang);
document.getElementById('btn-tambah-item').addEventListener('click', tambahItemKeKeranjang);
document.getElementById('input-uang-bayar').addEventListener('input', hitungKembalianOtomatis);
window.switchTab = function(tabId) {    
    // Sembunyikan semua konten tab
    document.getElementById('content-keranjang').style.display = 'none';    
    document.getElementById('content-riwayat').style.display = 'none';    
    document.getElementById('content-stok').style.display = 'none'; // Tambahan
    
    // Reset status aktif tombol
    document.getElementById('tab-keranjang-btn').classList.remove('active');    
    document.getElementById('tab-riwayat-btn').classList.remove('active');
    document.getElementById('tab-stok-btn').classList.remove('active'); // Tambahan

    if(tabId === 'keranjang') {        
        document.getElementById('content-keranjang').style.display = 'block';        
        document.getElementById('tab-keranjang-btn').classList.add('active');
    } else if(tabId === 'riwayat') {        
        document.getElementById('content-riwayat').style.display = 'block';        
        document.getElementById('tab-riwayat-btn').classList.add('active');        
        memuatRiwayatInternalKasir();     
    } else if(tabId === 'stok') { // Tambahan
        document.getElementById('content-stok').style.display = 'block';        
        document.getElementById('tab-stok-btn').classList.add('active');        
        renderTabelStok(); // Panggil fungsi render stok
    }
};
window.editKuantitasKeranjang = editKuantitasKeranjang;
window.hapusItemKeranjang = hapusItemKeranjang;
window.setPaymentMethod = setPaymentMethod;
window.prosesFinalisasiPembayaran = prosesFinalisasiPembayaran;
window.konfirmasiMedsosLunas = konfirmasiMedsosLunas;
window.tutupModalNonCash = tutupModalNonCash;
window.tutupModalStruk = tutupModalStruk;
window.cetakUlangNotaSpesifik = cetakUlangNotaSpesifik;
window.toggleTheme = toggleTheme;

// Fungsi untuk menampilkan tabel stok barang
window.renderTabelStok = function(filterText = '') {
    const tbody = document.getElementById('stok-table-body');
    if (!tbody) return;
    tbody.innerHTML = '';

    // Filter produk berdasarkan input pencarian (nama atau barcode)
    const produkTersaring = listProduk.filter(item => 
        item.nama.toLowerCase().includes(filterText.toLowerCase()) || 
        item.barcode.toLowerCase().includes(filterText.toLowerCase())
    );

    if (produkTersaring.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted);">Barang tidak ditemukan</td></tr>`;
        return;
    }

    produkTersaring.forEach((item, idx) => {
        let statusBadge = '';
        
        // Pengkondisian warna badge pastel berdasarkan jumlah stok
        if (item.stok <= 0) {
            statusBadge = `<span class="badge-metode" style="background: #ffe3e3; color: #c53030;">Habis</span>`;
        } else if (item.stok <= 5) {
            statusBadge = `<span class="badge-metode" style="background: var(--pastel-yellow); color: #744210;">Menipis</span>`;
        } else {
            statusBadge = `<span class="badge-metode" style="background: var(--pastel-green); color: #1c4521;">Aman</span>`;
        }

        tbody.innerHTML += `
            <tr>
                <td>${idx + 1}</td>
                <td><code style="background:var(--bg-main); padding:4px 8px; border-radius:6px;">${item.barcode}</code></td>
                <td><strong>${item.nama}</strong></td>
                <td>Rp ${item.harga.toLocaleString('id-ID')}</td>
                <td><strong>${item.stok}</strong> unit</td>
                <td>${statusBadge}</td>
            </tr>
        `;
    });
};

// Fungsi pencarian real-time saat user mengetik
window.searchStokBarang = function() {
    const query = document.getElementById('search-stok').value;
    renderTabelStok(query);
};