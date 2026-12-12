export function HowItWorksSection() {
  const steps = [
    {
      num: '01. Pilih Aplikasi & Paket',
      desc: 'Pilih aplikasi premium dan durasi paket yang Anda butuhkan tanpa perlu login akun Google terlebih dahulu.',
    },
    {
      num: '02. Isi Nama, No. HP & Bayar Borderpay.id',
      desc: 'Masukkan nama lengkap dan nomor WhatsApp aktif Anda, lalu selesaikan pembayaran QRIS atau VA lewat Borderpay.id.',
    },
    {
      num: '03. Admin Hubungi via WhatsApp',
      desc: 'Setelah webhook Borderpay.id mengonfirmasi lunas, pesanan langsung diteruskan ke admin untuk dikirimkan detail akun via WhatsApp.',
    },
  ];

  return (
    <section id="cara-order" className="scroll-mt-20 border-t border-zinc-200 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-16">
        <div className="max-w-2xl space-y-2 mb-10">
          <p className="text-xs font-medium text-blue-700">Alur Pemesanan</p>
          <h2 className="text-2xl sm:text-3xl font-bold text-zinc-950 font-display text-balance">
            Proses transparan dari pemilihan paket hingga pengiriman akun ke WhatsApp.
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {steps.map((step) => (
            <div key={step.num} className="space-y-2.5 border-t border-zinc-200 pt-5">
              <h3 className="text-base font-bold text-zinc-950 font-display">
                {step.num}
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
