import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, Send, ShieldAlert, Sparkles, X } from 'lucide-react';
import type { AnatomyOrganId, UISnapshot, WorkspaceModule } from '../../types';
import { ANATOMY_ORGANS } from '../../data/anatomy';
import { formatTime } from '../../utils/math';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface AssistantContext {
  module: WorkspaceModule;
  selectedOrgan: AnatomyOrganId | null;
  snapshot: UISnapshot;
}

/**
 * Local educational knowledge provider (zero API keys, zero backend required).
 * Strictly educational: never acts as a physician, diagnoses, or gives clinical treatment advice.
 */
function buildEducationalReply(prompt: string, ctx: AssistantContext): string {
  const q = prompt.toLowerCase();

  if (q.includes('tashxis') || q.includes('dori') || q.includes('davolash') || q.includes('operatsiya qil')) {
    return 'Eslatma: Men faqat SurgiMotion 3D ta’limiy simulyatori yordamchisiman. Men shifokor emasman, tibbiy tashxis qo‘ymayman va davolash bo‘yicha ko‘rsatma bermayman. Savollaringiz anatomiya tuzilishi yoki simulyator boshqaruvi haqida bo‘lsa, mamnuniyat bilan tushuntiraman.';
  }

  if (q.includes('natija') || q.includes('ball') || q.includes('xulosa') || q.includes('baho')) {
    const m = ctx.snapshot.metrics;
    const s = ctx.snapshot.score;
    return `Joriy mashg‘ulot xulosasi (${formatTime(m.elapsed)}):
• Umumiy simulyator ko‘rsatkichi: ${s.total} ball (bu faqat mashq ko‘rsatkichi, klinik malaka emas).
• Joylashtirilgan halqalar: ${m.placed}/${m.total}.
• Aniqlik: ${s.accuracy} ball · Ikki qo‘l koordinatsiyasi: ${s.coordination} ball · Tejamkorlik: ${s.economy} ball.
Maslahat: Ikkala qo‘lni baravar kadrda tutib, halqani maqsad ustunchasi ustida yashil halqa yonganda qo‘yib yuboring.`;
  }

  if (q.includes('ishora') || q.includes('kamera') || q.includes('boshqar') || q.includes('qo‘l')) {
    return `SurgiMotion 3D qo‘l ishoralari va boshqaruvi:
• Chimchilash (bosh + ko‘rsatkich barmoq): koordinatsiya mashqida asbob va halqalarni ushlash; anatomiya bo‘limida modelni aylantirish.
• Ikki qo‘l bilan chimchilab yaqinlashtirish/uzoqlashtirish: 3D anatomiya masshtabini o‘zgartirish.
• Ochiq kaft: asbob yoki obyektni qo‘yib yuborish.
• Ko‘rsatish ishorasi: diqqatni yo‘naltirish.
• Zaxira rejim: kamera bo‘lmasa, sichqoncha va klaviatura (WASD/Arrow + Space/Enter) bilan boshqarish mumkin.`;
  }

  if (q.includes('maqsad') || q.includes('mashq')) {
    return '“Ikki qo‘l koordinatsiyasi” mashqi ta’limiy maqsadda yaratilgan bo‘lib, ikkala qo‘lning sinxron harakati, ko‘z-qo‘l muvofiqligi, asbobni silliq boshqarish va aniqlik ko‘nikmalarini rivojlantirishga xizmat qiladi.';
  }

  // Match any organ mentioned or currently selected
  const organMatches: Array<{ keywords: string[]; id: AnatomyOrganId }> = [
    { keywords: ['yurak', 'heart', 'qorincha', 'bo‘lmacha', 'aorta'], id: 'heart' },
    { keywords: ['miya', 'brain', 'asab', 'peshona', 'gippokamp'], id: 'brain' },
    { keywords: ['o‘pka', 'nafas', 'bronx', 'traxeya', 'lung'], id: 'lungs' },
    { keywords: ['jigar', 'o‘t', 'liver'], id: 'liver' },
    { keywords: ['oshqozon', 'stomach', 'pankreas', 'taloq'], id: 'stomach' },
    { keywords: ['ingichka ichak', 'duodenum', 'jejunum'], id: 'small_intestine' },
    { keywords: ['yo‘g‘on ichak', 'chambar', 'appendiks'], id: 'large_intestine' },
    { keywords: ['ichak', 'intestin'], id: 'small_intestine' },
    { keywords: ['tashqi tana', 'teri'], id: 'external_body' },
    { keywords: ['buyrak', 'siydik nay', 'kidney'], id: 'kidneys' },
    { keywords: ['qovuq', 'pufak', 'bladder'], id: 'bladder' },
    { keywords: ['qon tomir', 'arteriya', 'vena', 'vessel'], id: 'vessels' },
    { keywords: ['qizilo‘ngach', 'esophag'], id: 'esophagus' },
    { keywords: ['skelet', 'suyak', 'umurtqa', 'qovurg‘a', 'bosh suyagi'], id: 'skeleton' },
    { keywords: ['mushak', 'muscle'], id: 'muscles' },
  ];

  const matched = organMatches.find((m) => m.keywords.some((kw) => q.includes(kw)))?.id ?? ctx.selectedOrgan;
  if (matched && ANATOMY_ORGANS[matched]) {
    const info = ANATOMY_ORGANS[matched];
    return `${info.nameUz} (${info.nameLat}):\n${info.summary}\n\nAsosiy ta’limiy faktlar:\n• ${info.facts.join('\n• ')}`;
  }

  return 'Anatomiya bo‘limida istalgan a’zoni (yurak, miya, o‘pka, jigar, oshqozon, buyrak, ichaklar, skelet, mushaklar) bosing yoki nomi bilan so‘rang. Shuningdek, kamera ishoralari yoki mashg‘ulot natijalari haqida ham so‘rashingiz mumkin.';
}

interface Props {
  context: AssistantContext;
  initialPrompt?: string | null;
  onClearInitialPrompt: () => void;
  onClose: () => void;
}

export function AnatomyAssistant({ context, initialPrompt, onClearInitialPrompt, onClose }: Props) {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Assalomu alaykum! Men SurgiMotion 3D ta’limiy yordamchisiman. 3D a’zolar tuzilishi, kamera ishoralari yoki mashq natijalari haqida so‘rashingiz mumkin.',
    },
  ]);
  const listRef = useRef<HTMLDivElement>(null);

  const sendQuestion = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const reply = buildEducationalReply(trimmed, context);
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: trimmed },
      { id: `a-${Date.now() + 1}`, role: 'assistant', text: reply },
    ]);
    setInput('');
  };

  useEffect(() => {
    if (initialPrompt) {
      sendQuestion(initialPrompt);
      onClearInitialPrompt();
    }
  }, [initialPrompt]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  return (
    <motion.div
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      data-ui-interactive
      className="pointer-events-auto fixed bottom-16 right-4 top-20 z-30 flex w-[min(92vw,360px)] flex-col overflow-hidden rounded-2xl border border-cyan-400/25 bg-[#07142a]/95 shadow-glass backdrop-blur-xl"
    >
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="grid h-8 w-8 place-items-center rounded-lg bg-cyan-400/20 text-cyan-300">
            <Bot size={17} />
          </div>
          <div>
            <h3 className="text-xs font-bold text-white">Ta’limiy AI Yordamchi</h3>
            <p className="text-[10px] text-slate-400">Lokal bilimlar bazasi · Kalitsiz</p>
          </div>
        </div>
        <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Yopish">
          <X size={16} />
        </button>
      </div>

      <div className="flex items-start gap-1.5 border-b border-white/10 bg-amber-500/[0.08] px-3.5 py-2 text-[10px] text-amber-100/85">
        <ShieldAlert size={13} className="mt-0.5 shrink-0 text-amber-300" />
        <span>Faqat ta’limiy tushuntirish beradi; shifokor maslahati, tashxis yoki klinik ko‘rsatma bermaydi.</span>
      </div>

      <div ref={listRef} className="flex-1 space-y-2.5 overflow-y-auto p-3.5 text-xs">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`whitespace-pre-line rounded-xl px-3 py-2 leading-relaxed ${
              m.role === 'user'
                ? 'ml-6 bg-sky-500/25 text-white'
                : 'mr-4 border border-white/10 bg-white/[0.04] text-slate-200'
            }`}
          >
            {m.text}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-1 border-t border-white/10 px-3 py-2">
        {[
          context.selectedOrgan ? `${ANATOMY_ORGANS[context.selectedOrgan].nameUz} haqida` : 'Yurak haqida',
          'Kamera ishoralari',
          'Mashq natijalarim',
        ].map((chip) => (
          <button
            key={chip}
            onClick={() => sendQuestion(chip)}
            className="flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] text-sky-200 hover:bg-white/10"
          >
            <Sparkles size={10} /> {chip}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion(input);
        }}
        className="flex items-center gap-2 border-t border-white/10 p-3"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Anatomiya yoki boshqaruv haqida so‘rang…"
          className="flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-sky-400/50 focus:outline-none"
        />
        <button
          type="submit"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-sky-500 text-white hover:bg-sky-400"
          aria-label="Yuborish"
        >
          <Send size={14} />
        </button>
      </form>
    </motion.div>
  );
}
