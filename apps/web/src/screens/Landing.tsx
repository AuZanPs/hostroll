import { computePay, formatRupiah, PLANS, PLAN_IDS, type PayScheme } from '@sorot/shared';
import { button, ButtonLink } from '../components/Button';
import { PayslipReceipt } from '../components/Receipt';
import {
  CalendarIcon,
  ChartIcon,
  CheckIcon,
  ClockIcon,
  DownloadIcon,
  LinkIcon,
  LiveIcon,
  SlipIcon,
  WalletIcon,
} from '../components/icons';

const DEMO_SCHEME: PayScheme = {
  hourlyRate: 22_000,
  commissionBps: 100,
  tiers: [{ minGmv: 60_000_000, bps: 150 }],
  attendanceBonus: 500_000,
  noShowPenalty: 150_000,
};
const hours = (n: number) => ({ startsAt: 0, endsAt: n * 3_600_000 });
const DEMO = computePay(DEMO_SCHEME, [
  ...Array.from({ length: 22 }, (_, i) => ({ status: 'done' as const, ...hours(4), gmv: 2_900_000 + i * 35_000 })),
]);

const STEPS = [
  {
    Icon: CalendarIcon,
    title: 'Susun jadwal mingguan',
    text: 'Pasang host ke slot TikTok Shop, Shopee Live, atau Lazada. Sorot menolak jadwal yang bentrok, dan satu ketukan menyalin minggu ini ke minggu depan.',
  },
  {
    Icon: ChartIcon,
    title: 'Catat hasil tiap live',
    text: 'Selesai live, isi GMV, jumlah order, dan penonton dari Seller Center. Host yang tidak muncul ditandai, jadi tidak ada yang lupa.',
  },
  {
    Icon: SlipIcon,
    title: 'Kirim slip gaji',
    text: 'Akhir bulan, gaji pokok per jam, komisi bertingkat, bonus kehadiran, dan potongan sudah terhitung. Bagikan link slip ke host lewat WhatsApp.',
  },
];

const FEATURES = [
  { Icon: WalletIcon, title: 'Komisi bertingkat', text: 'Naik tier di GMV tertentu, semua GMV ikut tarif baru.' },
  { Icon: ClockIcon, title: 'Jam live akurat', text: 'Jam on air dihitung dari jadwal, termasuk sesi lewat tengah malam.' },
  { Icon: LiveIcon, title: 'GMV per jam', text: 'Bandingkan host dengan adil, apa pun panjang shift mereka.' },
  { Icon: LinkIcon, title: 'Slip tanpa akun', text: 'Host membuka slipnya sendiri dari link, tanpa perlu daftar.' },
  { Icon: DownloadIcon, title: 'Ekspor CSV', text: 'Rekap gaji siap ditempel ke spreadsheet atau software akuntansi.' },
  { Icon: CheckIcon, title: 'Bayar pakai QRIS', text: 'Langganan dibayar per 30 hari lewat QRIS, e-wallet, atau VA.' },
];

const FAQ = [
  {
    q: 'Apakah Sorot terhubung langsung ke TikTok Shop atau Shopee?',
    a: 'Belum. Untuk sekarang GMV tiap sesi diisi dari Seller Center, cukup satu angka per live. Integrasi otomatis ada di rencana kami.',
  },
  {
    q: 'Bagaimana kalau skema gaji host saya berbeda-beda?',
    a: 'Tiap host punya skemanya sendiri: tarif per jam, persen komisi, tier komisi, bonus kehadiran, dan potongan tidak hadir.',
  },
  {
    q: 'Apakah langganan diperpanjang otomatis?',
    a: 'Tidak. Paket dibeli per 30 hari. Saat masa aktif habis, toko kembali ke paket Gratis dan semua data tetap aman.',
  },
  {
    q: 'Bisa dipakai agensi yang pegang banyak brand?',
    a: 'Bisa. Paket Studio memuat 40 host, dan tiap sesi bisa diberi nama akun toko atau brand masing-masing.',
  },
];

export function Landing() {
  return (
    <main>
      <section className="hero">
        <div className="mx-auto grid max-w-[1200px] items-center gap-12 px-6 py-16 md:grid-cols-[1.1fr_0.9fr] md:px-11 md:py-24">
          <div>
            <p className="chip chip--live mb-6">
              <span className="live-dot" aria-hidden="true" />
              Untuk toko yang jualan lewat live
            </p>
            <h1 className="hero__title">
              Jadwal host live rapi. Gajinya terhitung sendiri.
            </h1>
            <p className="mt-6 max-w-[52ch] text-[17px] text-[var(--on-hero-muted)]">
              Sorot mengatur jadwal host TikTok Shop dan Shopee Live, mencatat GMV tiap sesi, lalu menghitung
              gaji pokok, komisi, bonus kehadiran, dan potongan. Slip gajinya tinggal dikirim.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <ButtonLink to="/daftar" variant="cobalt" size="lg">
                Mulai gratis
              </ButtonLink>
              <a href="#cara-kerja" className={button({ variant: 'hero', size: 'lg' })}>
                Lihat cara kerja
              </a>
            </div>
            <p className="mt-4 text-sm text-[var(--on-hero-muted)]">Gratis untuk 2 host. Tanpa kartu kredit.</p>
          </div>
          <div className="py-2">
            <PayslipReceipt
              shopName="Toko Kain Nusa"
              hostName="Rara A."
              month="2026-11"
              breakdown={DEMO}
              scheme={DEMO_SCHEME}
            />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-6 py-20 md:px-11">
        <h2 className="display max-w-[22ch]">Masih rekap jadwal di grup WhatsApp dan gaji di spreadsheet?</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {[
            ['Jadwal bentrok', 'Satu host dipasang di dua akun di jam yang sama, ketahuan saat live sudah mulai.'],
            ['Komisi salah hitung', 'Rumus spreadsheet berubah tiap bulan, host komplain, admin hitung ulang semalaman.'],
            ['GMV tercecer', 'Angka tiap sesi ada di screenshot, sulit tahu host mana yang paling menghasilkan.'],
          ].map(([title, text]) => (
            <div key={title} className="border-t border-border pt-5">
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="cara-kerja" className="border-y border-border bg-muted">
        <div className="mx-auto max-w-[1200px] px-6 py-20 md:px-11">
          <h2 className="display">Tiga langkah, tiap minggu</h2>
          <ol className="mt-10 grid gap-6 md:grid-cols-3">
            {STEPS.map(({ Icon, title, text }, i) => (
              <li key={title} className="card p-6">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-[var(--radius-button)] bg-secondary">
                    <Icon />
                  </span>
                  <span className="text-sm text-muted-foreground">Langkah {i + 1}</span>
                </div>
                <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-6 py-20 md:px-11">
        <h2 className="display">Dibuat untuk cara toko Indonesia menggaji host</h2>
        <div className="mt-10 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ Icon, title, text }) => (
            <div key={title}>
              <Icon />
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-muted-foreground">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="harga" className="border-t border-border">
        <div className="mx-auto max-w-[1200px] px-6 py-20 md:px-11">
          <h2 className="display">Harga</h2>
          <p className="mt-3 max-w-[60ch] text-muted-foreground">
            Dibayar per 30 hari dalam rupiah. Tidak diperpanjang otomatis, jadi tidak ada tagihan kejutan.
          </p>
          <PricingCards />
        </div>
      </section>

      <section id="tanya" className="border-t border-border bg-muted">
        <div className="mx-auto max-w-[860px] px-6 py-20 md:px-11">
          <h2 className="display">Tanya jawab</h2>
          <div className="mt-8 divide-y divide-[var(--line)] border-y border-border">
            {FAQ.map(({ q, a }) => (
              <details key={q} className="group py-5">
                <summary className="cursor-pointer list-none font-semibold marker:hidden">
                  <span className="flex items-center justify-between gap-4">
                    {q}
                    <span className="text-muted-foreground transition-transform group-open:rotate-45" aria-hidden="true">
                      +
                    </span>
                  </span>
                </summary>
                <p className="mt-3 text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-6 py-20 text-center md:px-11">
        <h2 className="display">Live malam ini, gaji akhir bulan, satu tempat.</h2>
        <div className="mt-8 flex justify-center">
          <ButtonLink to="/daftar" variant="primary" size="lg">
            Daftar gratis
          </ButtonLink>
        </div>
      </section>
    </main>
  );
}

export function PricingCards({ current, onPick }: { current?: string; onPick?: (plan: 'toko' | 'studio') => void }) {
  return (
    <div className="mt-10 grid gap-4 lg:grid-cols-3">
      {PLAN_IDS.map((id) => {
        const plan = PLANS[id];
        const featured = id === 'toko';
        return (
          <div key={id} className={`card flex flex-col p-6 ${featured ? 'shadow-[inset_0_0_0_1.5px_var(--accent)]' : ''}`}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">{plan.name}</h3>
              {featured ? <span className="chip">Paling dipilih</span> : null}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{plan.tagline}</p>
            <p className="mt-6">
              <span className="text-[32px] font-semibold tracking-tight tabular-nums">
                {plan.priceIdr === 0 ? 'Rp0' : formatRupiah(plan.priceIdr)}
              </span>
              <span className="text-muted-foreground"> / 30 hari</span>
            </p>
            <ul className="mt-6 flex-1 space-y-2.5 text-[15px]">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <CheckIcon size={18} className="mt-0.5 shrink-0" />
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-8">
              {onPick ? (
                id === 'gratis' ? (
                  <p className="text-sm text-muted-foreground">
                    {current === 'gratis' ? 'Paket kamu sekarang.' : 'Kembali ke Gratis saat masa aktif habis.'}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => onPick(id)}
                    className={`inline-flex h-11 w-full items-center justify-center rounded-[var(--radius-button)] text-sm font-semibold transition-transform active:scale-[0.97] ${
                      featured ? 'bg-primary text-primary-foreground' : 'bg-secondary shadow-[inset_0_0_0_1px_var(--line)]'
                    }`}
                  >
                    {current === id ? `Perpanjang ${plan.name}` : `Pilih ${plan.name}`}
                  </button>
                )
              ) : (
                <ButtonLink
                  to={id === 'gratis' ? '/daftar' : `/daftar?paket=${id}`}
                  variant={featured ? 'primary' : 'secondary'}
                  block
                >
                  {id === 'gratis' ? 'Mulai gratis' : `Coba ${plan.name}`}
                </ButtonLink>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
