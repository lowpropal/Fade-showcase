# Catatan Audit Revisi Client — 30 November 2026

Dokumen ini menyimpan pemahaman kerja dari brief dan klarifikasi client untuk lima point revisi. Ini adalah catatan analisis, bukan spesifikasi implementasi final. Tidak ada data live yang diubah saat catatan ini dibuat.

## 1. Riwayat masa kerja dan atribusi handover

Rentang yang disampaikan client:

| Peran | Nama | Mulai | Berakhir |
|---|---|---|---|
| Manager | Ismail | 26 Februari | 25 Agustus |
| Manager | Aru | 1 Juli | Sekarang |
| Sales | Dimas | 9 Maret | 18 Agustus |
| Sales | Aryo | 13 April | 18 Agustus |
| Sales | Risma | 18 Mei | 29 Juli |
| Sales | Mey | 7 Agustus | 25 November |
| Sales | Niko | 3 Juni | Sekarang |
| Sales | Nurdin | 25 Juni | Sekarang |
| Sales | Akim | 1 September | Sekarang |
| Sales | Ronald | 4 September | Sekarang |
| Sales | Aldy | 10 November | Sekarang |

Tahun untuk tanggal-tanggal ini perlu mengikuti konteks master/periode bisnis dan diverifikasi sebelum disimpan sebagai tanggal penuh. Masa kerja bukan tanggal handover per toko atau invoice. Masa Manager Ismail dan Aru tumpang tindih dari 1 Juli sampai 25 Agustus; jangan menebak pemilik KPI dari rentang itu. Gunakan atribusi order yang eksplisit pada invoice bila sudah tersedia.

### Hasil pemeriksaan sumber invoice untuk point ini

Pemeriksaan read-only pada `Invoice_Collection` menemukan 395 invoice. Ada 81 invoice dengan `Sales_KPI_Order` milik anggota historis yang disebutkan (Ismail 35, Dimas 31, Aryo 9, Risma 5, Mey 1). Ini menunjukkan `Sales_Historis` tidak boleh dipakai sebagai pengganti pemilik order: `Sales_Historis` mencatat PIC saat toko di-onboard dan jumlah per nama berbeda dari `Sales_KPI_Order`.

Untuk 81 invoice tersebut, status saat ini di workbook adalah 66 `Lunas` dan 15 `Belum Bayar`. Kolom PIC saat ini mengarah ke Aru (25), Ronald (26), Akim (24), Niko (2), Nurdin (1), atau `No Sales` (3). Data ini mendukung pemisahan pemilik order dari PIC sekarang, tetapi status saat ini tidak membuktikan apakah invoice sudah lunas pada tanggal handover.

Ada 26 invoice pada kelompok ini dengan `Sales_KPI_Pembayaran` berbeda dari `Sales_KPI_Order`: 19 ditandai Aru, 3 Ismail, dan masing-masing 1 Nurdin, Niko, Akim, serta Ronald. Contoh yang perlu dikonfirmasi ke sumber adalah `SI.2026.06.00191`: order Dimas, PIC pembayaran Dimas, PIC saat ini Aru, status Lunas, dan tanggal bayar terakhir 20 Agustus, dua hari setelah akhir masa kerja Dimas yang diberikan. Ini belum tentu salah, tetapi tidak aman untuk mengganti atribusi berdasarkan tanggal masa kerja saja.

Workbook hanya menyediakan total terbayar dan tanggal pembayaran terakhir per invoice. Tidak ada tanggal handover per invoice/toko maupun ledger yang menunjukkan saldo dan cicilan pada saat handover. Karena itu, pembagian invoice menjadi “lunas sebelum handover” dan “dilimpahkan ke PIC baru” belum dapat dipastikan dengan akurat dari data yang tersedia. Tanggal masa kerja tampak merujuk ke 2026 dari konteks master, tetapi tahunnya tidak ditulis dalam jawaban client dan perlu dikonfirmasi sebelum menjadi data tanggal.

**Kesimpulan point 1:** gunakan `Sales_KPI_Order` untuk pemilik KPI order, `Sales_KPI_Pembayaran` untuk atribusi pembayaran yang diberikan sumber, dan `Sales_Saat_Ini`/`PIC_Performance` untuk PIC terkini. Jangan membuat tanggal handover atau mengubah PIC pembayaran secara otomatis dari tanggal resign. Implementasi klasifikasi status sebelum/sesudah handover menunggu tanggal efektif yang disetujui per invoice/toko dan data riwayat pembayaran yang memadai.

## 2. KPI penjualan dan penagihan

### Aturan bisnis dari client

- QTY penjualan dan **Revenue berdasarkan Invoice** melekat pada Sales yang memperoleh order, tanpa dipengaruhi status pembayaran.
- KPI penagihan melekat pada Sales yang menerima pembayaran.
- Contoh: order Ismail tetap menjadi penjualan Ismail. Jika Aru kemudian menerima pembayaran atas invoice itu, pembayaran tersebut menjadi KPI penagihan Aru.
- Target penagihan khusus Area Manager (Aru) direncanakan, tetapi belum ditetapkan. Jangan menghitung persentase pencapaian terhadap target nol atau target buatan.
- Dashboard perlu membantu membedakan pembayaran yang berasal dari order Sales itu sendiri dengan pembayaran hasil limpahan/handover.

### Tambahan arahan kartu Dashboard dari client

Brief tambahan: `Tabel_Revisi_Kartu_Dashboard_30_Nov_2026-v2.docx`. Screenshot lampiran mengonfirmasi susunan dan contoh label kartu.

Client meminta KPI `Revenue` dihilangkan sebagai kartu terpisah dan mengganti label nilai tagihan menjadi **Nilai Invoice**. Susunan yang diminta:

1. **Penjualan:** satu kartu bertumpuk, header “Penjualan”, metrik utama “Qty Berdasarkan Invoice”, lalu “Nilai Invoice” sebagai rincian bawah.
2. Hapus kartu **Revenue** yang berdiri sendiri karena nilainya sudah menjadi rincian pada kartu Penjualan.
3. Pertahankan kartu **Pembayaran Masuk** sebagai nominal kas masuk. Ganti keterangan “Kas masuk teratribusi” dengan teks “dari [xx] item terjual”.

QTY dan Nilai Invoice mengikuti pemilik order. Nominal Pembayaran Masuk mengikuti Sales penerima pembayaran, serta perlu dapat dibedakan antara tagihan sendiri dan hasil limpahan.

Arahan v2 menyebut jumlah **item terjual**, bukan unit terbayar. Interpretasi implementasi yang konsisten adalah memakai QTY berdasarkan invoice untuk periode dan cakupan Sales yang sedang dipilih pada dashboard, sebagai teks pendukung kartu pembayaran. Angka itu tidak boleh disebut QTY terbayar atau dihitung dari rasio rupiah pembayaran. Workbook memang belum memiliki `Qty_Terbayar` atau alokasi unit per transaksi.

### Kecocokan dengan logika aplikasi saat ini

Dashboard Admin dan Sales saat ini menampilkan kartu QTY penjualan, Revenue, dan Pembayaran Masuk secara terpisah. Mesin menghitung QTY dan revenue dari invoice atau `Sales_Monthly`, tetapi pembayaran masuk saat ini dibatasi berdasarkan PIC saat ini dan tanggal bayar terakhir. Kolom `Sales_KPI_Pembayaran` belum menjadi dasar scope pembayaran pada KPI. Maka perubahan point ini memerlukan penyesuaian logika atribusi, bukan sekadar mengganti judul kartu.

### Pembacaan data yang tersedia

Workbook `FADE_Master_5Sheet_Data_Lengkap Update Version.xlsx` memisahkan `Sales_KPI_Order`, `Sales_KPI_Pembayaran`, `Terbayar_IDR`, `Tgl_Bayar_Terakhir`, serta `KPI_ID Pembayaran` pada `Invoice_Collection`. Contoh invoice menunjukkan order Ismail dengan PIC sekarang Aru dan atribusi pembayaran Aru.

Namun, workbook saat ini mencatat total terbayar dan satu tanggal bayar terakhir per invoice, bukan satu baris untuk setiap transaksi pembayaran. Data tersebut belum cukup untuk membagi cicilan lintas tanggal atau antarpenagih secara presisi. Jika pembayaran dapat diterima oleh beberapa Sales, sumber perlu menyediakan transaksi individual setidaknya berisi ID invoice, tanggal bayar, nominal, dan Sales penerima.

Client menyebut ingin melihat QTY terbayar juga. Belum ada aturan atau data sumber yang menunjukkan berapa unit yang dianggap terbayar ketika invoice berisi beberapa SKU/harga dan hanya dibayar sebagian. Jangan menyimpulkan QTY terbayar dengan membagi nominal pembayaran terhadap total invoice.

## 3. Dashboard dan akses Sales historis

Klarifikasi client mengarah bahwa anggota Sales historis perlu dashboard sendiri, dan data terkait dapat dipantau Admin, Manager, serta PIC yang relevan. Arah model yang disarankan adalah satu dataset bersama dengan ringkasan serta akses sesuai role, bukan salinan data terpisah.

Cakupan akun historis masih perlu dicatat eksplisit sebelum pengaturan akses: Ismail disebut sebagai Manager sebelumnya, tetapi juga termasuk pembahasan dashboard historis. Pastikan apakah akun Ismail adalah akun Manager, akun personal untuk KPI order historis, atau akses lain yang disetujui. Tentukan juga apakah Sales penerima limpahan boleh melihat seluruh invoice atau hanya informasi yang diperlukan untuk penagihan.

Kode saat ini membatasi data Sales terutama berdasarkan PIC sekarang. Model akses itu belum cukup untuk menampilkan order historis dan penagihan lintas PIC secara bersamaan tanpa perluasan aturan akses yang terencana.

## 4. Target kosong pada `Sales_Monthly`

Client mengonfirmasi target kosong pada November berarti target tidak ditetapkan; nilai aktual penjualan tetap valid. Representasi yang dimaksud adalah aktual tetap tampil, target/achievement ditampilkan sebagai belum ditetapkan, dan nilai kosong tidak dikonversi menjadi target nol.

Implementasi lokal menyelaraskan impor dengan keputusan ini: baris dengan target kosong tetap diterima, target disimpan sebagai belum ditetapkan, dan target angka nol eksplisit tetap dibedakan. Karena skema backend mewajibkan `target_qty` angka, nilai kolom ini disimpan sebagai 0 hanya sebagai nilai teknis; penanda `targetSet: false` di metadata menjadi sumber status target yang sebenarnya. UI tidak menghitung achievement dari target kosong atau menampilkan target kosong sebagai 0. Data aktual pada baris tetap disimpan.

## 5. Nama dan username Ronald

Nama tampil Sales adalah **Ronald** dan username login juga harus menjadi **`sales_ronald`**. Username lama `sales_roland` tidak dipertahankan. Perubahan label saja tidak cukup: roster, pemetaan importer, akun autentikasi/profil, dan referensi yang memakai username perlu diperiksa bersama sebelum aktivasi.

## Ringkasan status pemahaman

**Sudah jelas dari client:** atribusi penjualan vs penagihan; target kosong berarti tidak ditetapkan; Sales historis memerlukan dashboard sendiri; label dan username `Ronald` / `sales_ronald`.

**Masih perlu data/ketetapan untuk implementasi akurat:** transaksi pembayaran per cicilan (terutama bila lebih dari satu penagih); definisi dan sumber QTY terbayar; role/cakupan akun Ismail serta batas akses Sales historis; dan tanggal handover invoice/toko bila tanggal tersebut memang diperlukan terpisah dari `Sales_KPI_Order`.

**Batas saat ini:** workbook menyediakan atribusi KPI order dan pembayaran per invoice, tetapi belum menyediakan ledger transaksi pembayaran. Maka nominal pembayaran lintas penagih/tanggal dan QTY terbayar tidak boleh dianggap akurat hanya dari agregat per invoice.

## Catatan penyelesaian blocker point 1–2 (30 November 2026)

- Importer kini menormalkan header multi-baris/bercatatan seperti `Sales_Saat_Ini (PIC saat ini)`, memvalidasi pemilik order dan penagih terhadap roster Sales, serta mengizinkan PIC `No Sales` sebagai invoice tanpa PIC aktif. Baris tanpa PIC disimpan dengan `sales_id` kosong; migrasi backend harus membuat kolom tersebut nullable agar nilai sumber tidak dipalsukan menjadi Sales lain.
- Nama tampilan dan username aplikasi mengikuti keputusan client: `Ronald` dan `sales_ronald`. Nilai lama `Roland` di data/target dinormalisasi sebagai alias ke Ronald; username lama ditolak pada form login, sementara kode aplikasi masih menerjemahkan username baru ke identitas Auth lama `sales_roland@fade.invalid` sampai email Auth dapat diganti melalui alur kredensial yang aman.
- Scope KPI dipisahkan: Qty/Nilai Invoice mengikuti pemilik order, Pembayaran Masuk mengikuti Sales penagih, dan outstanding mengikuti PIC sekarang. Invoice yang dapat diakses akun Sales mencakup invoice yang beratribusi sebagai PIC sekarang, pemilik order, atau penagih. Pilihan filter Admin/Manager memuat seluruh nama dari tiga atribusi tersebut.
- Uji payload pada salinan master menghasilkan 395 invoice, 68 target bulanan (18 ditetapkan, 50 kosong), dan tiga invoice tanpa PIC aktif. Ketiga baris `No Sales` tetap mengarah ke pemilik order/penagih yang tertulis pada sumber.
- Validasi menemukan satu referensi reward yang tidak ada di `Invoice_Collection`: baris 227, `RWD-F8DE064C49FB6`, semula menunjuk `SI.2026.10.00144`. Salinan sumber terkoreksi dibuat di samping workbook asli sebagai `FADE_Master_5Sheet_Data_Lengkap Update Version - Reward Reference Fixed.xlsx`. Referensi diperbaiki ke `SI.2026.10.00170`, satu-satunya invoice Oktober pada toko MISTER VAPOR ACEH (`FADE-0031`); 50 pcs, nilai invoice Rp3.206.250, dan outstanding Rp3.206.250 cocok dengan baris invoice. Baris reward kini menandai invoice ditemukan dan membawa nilai/outstanding tersebut.
- Migrasi `202611300001_fade_invoice_attribution_scope.sql` telah dijalankan pada project Supabase production `nduzczauaibgwjuwhuod` setelah persetujuan eksplisit. Query baca-saja pascamigrasi mengonfirmasi roster `SLS-ROL:Ronald:sales_ronald`, kolom `fade_invoices.sales_id` nullable (`YES`), dan tiga policy atribusi untuk invoice, toko, reward.
- Query live menemukan reward `RWD-F8DE064C49FB6` masih memakai referensi lama `SI.2026.10.00144`, `invoiceMatchCount=0`, dan source value/outstanding 0. Invoice yang cocok `SI.2026.10.00170` sudah ada di live sebagai MISTER VAPOR ACEH, tanggal 31 Oktober 2026, nilai Rp3.206.250, pembayaran Rp0, outstanding Rp3.206.250. Salinan master terkoreksi lolos `build_payload`: 8 Sales, 158 toko, 395 invoice, 68 target, 311 reward, tanpa referensi invoice yang hilang.
- Pada 30 November 2026, password Supabase Auth untuk tepat 10 akun Sales (5 aktif dan 5 historis) disamakan sesuai permintaan. Update memakai daftar email Sales eksplisit dan guard transaksi yang membatalkan perubahan jika jumlah akun cocok bukan 10. Admin dan Manager tidak termasuk. Password tidak dicatat di repository.
- Uji simulasi KPI, sintaks JavaScript/Python, validasi payload pada workbook terkoreksi, dan `git diff --check` sudah dijalankan. Migrasi schema live sudah diterapkan; record reward live belum disinkronkan dari workbook terkoreksi. Perubahan kode lokal belum di-commit, di-push, atau di-deploy. Nominal pembayaran tetap terbatas pada total pembayaran per invoice dan tanggal bayar terakhir di sumber; ledger pembayaran per transaksi belum tersedia.
