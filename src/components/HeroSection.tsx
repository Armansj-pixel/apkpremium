import { ArrowRight } from 'lucide-react';
import { HERO_IMAGE_URL } from '../data/seedCatalog';

interface HeroSectionProps {
  announcement?: string;
  onExploreCatalog: () => void;
  onOpenOrderLookup: () => void;
}

export function HeroSection({
  announcement,
  onExploreCatalog,
  onOpenOrderLookup,
}: HeroSectionProps) {
  return (
    <section className="border-b border-zinc-200 bg-[#FAF9F6]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
            <div className="space-y-5">
              <p className="text-xs font-medium text-zinc-500 tracking-wide">
                {announcement || 'Langganan Digital Resmi · Checkout QRIS & VA Borderpay.id'}
              </p>

              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-zinc-950 leading-[1.1] text-balance font-display">
                Akses aplikasi premium resmi tanpa biaya langganan penuh.
              </h1>

              <p className="text-base text-zinc-600 leading-relaxed max-w-xl">
                Pilih paket hiburan, AI produktivitas, hingga studio desain dengan garansi penuh selama masa aktif. Pembayaran diproses otomatis via QRIS dan Virtual Account Borderpay.id.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={onExploreCatalog}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <span>Jelajahi Katalog</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onOpenOrderLookup}
                className="px-5 py-3 text-sm font-medium text-zinc-800 bg-white border border-zinc-300 rounded-lg hover:bg-zinc-50 transition-colors whitespace-nowrap shrink-0"
              >
                Lacak Pesanan
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-64 sm:h-80 lg:h-full min-h-[280px] rounded-xl overflow-hidden bg-zinc-200 border border-zinc-200">
              <img
                src={HERO_IMAGE_URL}
                alt="Meja kerja minimalis dengan laptop, headphone nirkabel, dan akses aplikasi produktivitas"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* 4-column Store Guarantee Strip below hero split */}
        <div className="mt-10 pt-8 border-t border-zinc-200 grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <p className="text-2xl font-bold text-zinc-950 font-mono tabular-nums">1–5 Menit</p>
            <p className="text-xs text-zinc-600 mt-1">Penerbitan akun setelah pembayaran terkonfirmasi</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-zinc-950 font-mono tabular-nums">100%</p>
            <p className="text-xs text-zinc-600 mt-1">Garansi penggantian akun selama masa aktif</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-zinc-950 font-mono tabular-nums">QRIS & VA</p>
            <p className="text-xs text-zinc-600 mt-1">Pembayaran otomatis terintegrasi Borderpay.id</p>
          </div>
          <div>
            <p className="text-2xl font-bold text-zinc-950 font-mono tabular-nums">24 Jam</p>
            <p className="text-xs text-zinc-600 mt-1">Bantuan klaim garansi melalui WhatsApp</p>
          </div>
        </div>
      </div>
    </section>
  );
}
