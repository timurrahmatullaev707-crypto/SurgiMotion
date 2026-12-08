import { motion } from 'framer-motion';
import { Camera, ChevronRight, Hand, Keyboard, Layers, ShieldCheck, Sparkles, Stethoscope, Waves } from 'lucide-react';

interface Props {
  onAnatomy: () => void;
  onCamera: () => void;
  onClinical: () => void;
  onManual: () => void;
}

const FEATURES = [
  { icon: Layers, title: '3D Inson Anatomiyasi', text: '7 ta tizim: skelet, mushaklar, yurak, o‘pka, miya, jigar, oshqozon va buyraklar' },
  { icon: Stethoscope, title: '5 klinik holat', text: 'Tashxis, vitallar, davolash yo‘li va bosqichma-bosqich operatsiya' },
  { icon: ShieldCheck, title: 'To‘liq maxfiylik', text: 'Video faqat qurilmangizda qayta ishlanadi, serverga yuborilmaydi' },
];

export function WelcomeScreen({ onAnatomy, onCamera, onClinical, onManual }: Props) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      data-ui-interactive
      className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-[#020610]/70 p-4 backdrop-blur-sm"
    >
      <motion.div
        initial={{ y: 22, scale: 0.98 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 24 }}
        className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-white/10 bg-gradient-to-br from-[#0d1d38]/95 to-[#050d1c]/95 shadow-glass"
      >
        <div className="relative overflow-hidden border-b border-white/10 px-7 py-6">
          <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-sky-500/20 blur-3xl" />
          <div className="absolute bottom-0 left-1/3 h-32 w-32 rounded-full bg-cyan-500/10 blur-3xl" />
          <div className="relative">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-sky-400/25 bg-sky-400/10 px-3 py-1 text-[11px] font-semibold text-sky-200">
              <Sparkles size={13} /> SURGIMOTION 3D · TIBBIY TA’LIM VA ANATOMIYA SIMULYATORI
            </div>
            <h2 className="max-w-2xl text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl">
              3D inson anatomiyasi va <span className="bg-gradient-to-r from-sky-300 to-cyan-300 bg-clip-text text-transparent">real vaqtli qo‘l kuzatuvi</span> bitta platformada
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-400">
              Ilmiy asoslangan 3D a’zolar atlasini o‘rganing, klinik holatni tashxislang va
              veb-kamera orqali ikkala qo‘lingiz bilan bosqichma-bosqich operatsiyani bajaring.
            </p>
          </div>
        </div>

        <div className="grid gap-3 p-6 sm:grid-cols-2 lg:grid-cols-4">
          <button onClick={onCamera} className="group rounded-2xl border border-sky-400/35 bg-sky-400/10 p-4 text-left transition hover:border-sky-300/60 hover:bg-sky-400/20">
            <div className="flex items-center justify-between">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-sky-400/20 text-sky-200"><Camera size={20} /></div>
              <ChevronRight size={18} className="text-sky-300/60 transition group-hover:translate-x-1" />
            </div>
            <p className="mt-3 text-sm font-bold text-white">Kamera bilan mashq</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">Kalibrlash · ikki qo‘l kuzatuvi · asboblar</p>
            <p className="mt-2 inline-block rounded-md bg-sky-400/20 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-sky-200">Asosiy rejim</p>
          </button>

          <button onClick={onAnatomy} className="group rounded-2xl border border-cyan-400/30 bg-cyan-400/10 p-4 text-left transition hover:border-cyan-300/60 hover:bg-cyan-400/20">
            <div className="flex items-center justify-between">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-400/20 text-cyan-200"><Layers size={20} /></div>
              <ChevronRight size={18} className="text-cyan-300/60 transition group-hover:translate-x-1" />
            </div>
            <p className="mt-3 text-sm font-bold text-white">3D Anatomiya Atlasi</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">Skelet, mushaklar, ichki a’zolar, qon aylanishi</p>
          </button>

          <button onClick={onClinical} className="group rounded-2xl border border-rose-400/35 bg-rose-400/10 p-4 text-left transition hover:border-rose-300/60 hover:bg-rose-400/20">
            <div className="flex items-center justify-between">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-rose-400/20 text-rose-200"><Stethoscope size={20} /></div>
              <ChevronRight size={18} className="text-rose-300/60 transition group-hover:translate-x-1" />
            </div>
            <p className="mt-3 text-sm font-bold text-white">Klinik amaliyot</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">Tashxis · davolash yo‘li · 5 ta operatsiya</p>
            <p className="mt-2 inline-block rounded-md bg-rose-400/20 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-rose-200">Yangi</p>
          </button>

          <button onClick={onManual} className="group rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-left transition hover:border-emerald-400/40 hover:bg-emerald-400/10">
            <div className="flex items-center justify-between">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-400/15 text-emerald-200"><Keyboard size={20} /></div>
              <ChevronRight size={18} className="text-slate-500 transition group-hover:translate-x-1" />
            </div>
            <p className="mt-3 text-sm font-bold text-white">Qo‘lda boshqarish</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">Sichqoncha va klaviatura zaxirasi</p>
          </button>
        </div>

        <div className="border-t border-white/[0.07] px-6 py-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="flex items-start gap-2.5">
                <feature.icon size={16} className="mt-0.5 shrink-0 text-sky-400" />
                <div>
                  <p className="text-[11px] font-semibold text-slate-200">{feature.title}</p>
                  <p className="text-[10px] leading-relaxed text-slate-500">{feature.text}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-[10px] text-slate-500">
            <Hand size={12} /> <Waves size={12} className="hidden" /> Eslatma: SurgiMotion faqat ta’limiy simulyator bo‘lib, haqiqiy klinik tayyorgarlik yoki tibbiy sertifikat o‘rnini bosmaydi.
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
}
