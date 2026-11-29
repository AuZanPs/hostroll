import { Link } from 'react-router';

const PAGES = {
  syarat: {
    title: 'Syarat layanan',
    body: (
      <>
        <p>Syarat ini berlaku untuk pemakaian Sorot oleh pemilik toko dan timnya.</p>
        <h2>Akun dan data</h2>
        <p>
          Kamu bertanggung jawab atas akun dan isian di dalamnya, termasuk data host dan angka GMV. Sorot menghitung gaji dari
          data yang kamu masukkan; periksa slip sebelum membayar host.
        </p>
        <h2>Paket berbayar</h2>
        <ul>
          <li>Paket Toko dan Studio dibeli per 30 hari dan tidak diperpanjang otomatis.</li>
          <li>Saat masa aktif habis, toko kembali ke paket Gratis. Data tidak dihapus.</li>
          <li>Harga dapat berubah; perubahan tidak memengaruhi masa aktif yang sudah dibayar.</li>
        </ul>
        <h2>Pemakaian yang dilarang</h2>
        <p>Jangan memakai Sorot untuk menyimpan data yang melanggar hukum atau data pribadi orang tanpa dasar yang sah.</p>
      </>
    ),
  },
  privasi: {
    title: 'Kebijakan privasi',
    body: (
      <>
        <p>Kami menyimpan sesedikit mungkin data, sesuai UU Pelindungan Data Pribadi.</p>
        <h2>Yang kami simpan</h2>
        <ul>
          <li>Nama dan email pemilik akun.</li>
          <li>Nama host, nomor WhatsApp (opsional), skema gaji, jadwal, dan hasil live yang kamu masukkan.</li>
          <li>Riwayat pembayaran paket. Data kartu atau rekening diproses oleh Midtrans, tidak disimpan oleh Sorot.</li>
        </ul>
        <h2>Link slip gaji</h2>
        <p>Siapa pun yang memegang link slip bisa membukanya. Kirim link hanya ke host yang bersangkutan.</p>
        <h2>Menghapus data</h2>
        <p>Kamu bisa menghapus host dan sesi kapan saja. Untuk menghapus seluruh akun, hubungi kami lewat email.</p>
      </>
    ),
  },
  refund: {
    title: 'Kebijakan refund',
    body: (
      <>
        <p>Paket dibeli per 30 hari tanpa perpanjangan otomatis, jadi tidak ada tagihan yang tidak kamu setujui.</p>
        <ul>
          <li>Refund penuh bisa diminta dalam 7 hari setelah pembayaran pertama untuk sebuah paket.</li>
          <li>Pembayaran ganda karena gangguan sistem selalu dikembalikan.</li>
          <li>Refund dikirim ke metode pembayaran asal melalui Midtrans dalam 14 hari kerja.</li>
        </ul>
      </>
    ),
  },
} as const;

export function Legal({ page }: { page: keyof typeof PAGES }) {
  const { title, body } = PAGES[page];
  return (
    <main className="mx-auto max-w-[760px] px-6 py-16 md:px-11">
      <h1 className="page-title">{title}</h1>
      <div className="prose-legal mt-6">{body}</div>
    </main>
  );
}

export function NotFound() {
  return (
    <main className="mx-auto max-w-[760px] px-6 py-24 md:px-11">
      <h1 className="page-title">Halaman tidak ditemukan</h1>
      <p className="mt-3 text-muted-foreground">Link ini mungkin salah ketik atau sudah tidak dipakai.</p>
      <Link to="/" className="mt-6 inline-block font-medium underline underline-offset-4">
        Kembali ke beranda
      </Link>
    </main>
  );
}
