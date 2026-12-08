import type { SurgicalInstrumentId } from './surgicalInstruments';

/**
 * A single guided step of an operation. `instrument` ties the step to one of
 * the seven instruments on the back table, so the existing in-cavity action
 * engine can play the correct movement and the camera close-up.
 */
export interface ClinicalPhase {
  id: string;
  label: string;
  instrument: SurgicalInstrumentId;
  instrumentLabel: string;
  /** One-line command shown as the current guided step. */
  instruction: string;
  /** What the tool does inside the open abdomen. */
  action: string;
  /** Why the step matters. */
  rationale: string;
  /** Main complication the trainee must avoid. */
  risk: string;
  /** Extra clinical detail shown under the command. */
  detail: string;
}

export interface ClinicalVital {
  label: string;
  value: string;
  unit: string;
  color: string;
  state: 'normal' | 'warn' | 'danger';
}

export interface ClinicalLab {
  label: string;
  value: string;
  note: string;
}

export interface ClinicalQuiz {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
}

/** Small disease-specific object rendered inside the open cavity. */
export interface ClinicalPathology {
  shape: 'tube' | 'sac' | 'loop' | 'ulcer' | 'hernia';
  color: string;
  /** Offset from the cavity centre in metres. */
  position: [number, number, number];
  scale: [number, number, number];
  label: string;
}

export interface ClinicalCase {
  id: string;
  disease: string;
  operation: string;
  urgency: 'Shoshilinch' | 'Rejalashtirilgan';
  accent: string;
  patient: {
    name: string;
    age: number;
    sex: 'Erkak' | 'Ayol';
    complaint: string;
    history: string;
  };
  vitals: ClinicalVital[];
  labs: ClinicalLab[];
  diagnosis: string;
  diagnosisNote: string;
  summary: string;
  risks: string[];
  postOp: string[];
  pathology: ClinicalPathology;
  phases: ClinicalPhase[];
  quiz: ClinicalQuiz[];
}

const INSTRUMENTS: Record<SurgicalInstrumentId, string> = {
  scalpel: 'Skalpel',
  forceps: 'Pinset',
  scissors: 'Qaychi',
  hemostat: 'Qisqich',
  retractor: 'Retraktor',
  needle_holder: 'Igna ushlagich',
  gauze: 'Steril salfetka',
};

function phase(
  id: string,
  label: string,
  instrument: SurgicalInstrumentId,
  instruction: string,
  action: string,
  rationale: string,
  risk: string,
  detail: string,
): ClinicalPhase {
  return {
    id,
    label,
    instrument,
    instrumentLabel: INSTRUMENTS[instrument],
    instruction,
    action,
    rationale,
    risk,
    detail,
  };
}

export const CLINICAL_CASES: ClinicalCase[] = [
  {
    id: 'appendicitis',
    disease: 'O‘tkir appenditsit',
    operation: 'Appendektomiya',
    urgency: 'Shoshilinch',
    accent: '#fb7185',
    patient: {
      name: 'Bemor №1',
      age: 42,
      sex: 'Erkak',
      complaint: '12 soatdan beri qorin o‘ng pastki qismida og‘riq, ko‘ngil aynishi va isitma.',
      history: 'Og‘riq kindikdan boshlanib, o‘ng pastki qoriniga ko‘chgan. Ishtaha yo‘q.',
    },
    vitals: [
      { label: 'HR', value: '104', unit: 'bpm', color: '#f87171', state: 'warn' },
      { label: 'SpO₂', value: '97', unit: '%', color: '#38bdf8', state: 'normal' },
      { label: 'BP', value: '118/76', unit: 'mmHg', color: '#fbbf24', state: 'normal' },
      { label: 'Temp', value: '38.4', unit: '°C', color: '#f472b6', state: 'warn' },
    ],
    labs: [
      { label: 'Leykotsitlar', value: '14.2 ming', note: 'yuqori' },
      { label: 'CRP', value: '48 mg/l', note: 'yuqori' },
      { label: 'Alvarado', value: '8 ball', note: 'yuqori ehtimol' },
    ],
    diagnosis: 'O‘tkir appenditsit',
    diagnosisNote: 'Klinik belgilar, leykotsitoz va Alvarado shkalasi asosida.',
    summary:
      'Appendiks yallig‘langan. Perforatsiya va peritonitning oldini olish uchun shoshilinch appendektomiya zarur.',
    risks: ['Appendiks perforatsiyasi', 'Peritonit', 'Yara infeksiyasi'],
    postOp: [
      'Bemor 24 soat kuzatuvda qoldiriladi.',
      'Antibiotik kursi va og‘riq qoldiruvchi davolash belgilanadi.',
      'Faollikni bosqichma-bosqich oshirish tavsiya etiladi.',
    ],
    pathology: {
      shape: 'tube',
      color: '#d98b7a',
      position: [-0.015, 0.454, 0.02],
      scale: [0.05, 0.011, 0.011],
      label: 'Yallig‘langan appendiks',
    },
    phases: [
      phase(
        'incision',
        'Kesma',
        'scalpel',
        'McBurney nuqtasidan 5–6 sm kesma qiling.',
        'Kesma ochilmoqda',
        'Qorin devorini qatlamma-qatlam ochib, appendiksga kirish maydonini yaratadi.',
        'Qon ketishi va ichak shikastlanishi.',
        'Kesma qorin devorining barcha qatlamlaridan o‘tadi, lekin ichakka tegmasligi kerak.',
      ),
      phase(
        'expose',
        'Maydonni ochish',
        'retractor',
        'Retraktor bilan yara chetlarini tortib, maydonni kengaytiring.',
        'Yara chetlari tortilmoqda',
        'Yaxshi ko‘rinish maydoni xavfsiz ajratishning asosidir.',
        'To‘qimalarning ezilishi va cho‘zilishi.',
        'Retraktorni sekin qo‘ying: keskin tortish to‘qimani shikastlaydi.',
      ),
      phase(
        'identify',
        'Appendiksni topish',
        'forceps',
        'Appendiksni pinset bilan ushlab, ehtiyotkorlik bilan ko‘tarib turing.',
        'Appendiks ushlanmoqda',
        'Barqaror ushlash keyingi ajratish bosqichini xavfsiz qiladi.',
        'Yallig‘langan appendiksning perforatsiyasi.',
        'Pinsetni appendiksning erkin qismidan ushlang, asosidan emas.',
      ),
      phase(
        'dissect',
        'Mezappendiksni ajratish',
        'scissors',
        'Mezappendiksni qaychi bilan, qon tomirlarini ko‘z ostida ajrating.',
        'Mezappendiks ajratilmoqda',
        'Appendiksni qon ta’minotidan ajratish uchun zarur.',
        'Qon ketishi va to‘qima shikastlanishi.',
        'Ajratishni kichik qadamlar bilan bajaring va qon ketish nuqtalarini darhol nazorat qiling.',
      ),
      phase(
        'hemostasis',
        'Asosni bog‘lash',
        'hemostat',
        'Appendiks asosini qisqich bilan qisib, mustahkam bog‘lang.',
        'Appendiks asosi qisilmoqda',
        'Stump xavfsizligi perforatsiya va peritonitning oldini oladi.',
        'Stump yetishmovchiligi va qayta qon ketish.',
        'Bog‘lash asosdan 0,5 sm masofada, yetarli to‘qima qoldirib bajariladi.',
      ),
      phase(
        'clean',
        'Maydonni tozalash',
        'gauze',
        'Qorin bo‘shlig‘ini steril salfetka bilan tozalang.',
        'Maydon tozalanmoqda',
        'Kontaminatsiyani kamaytirib, yara infeksiyasi xavfini tushiradi.',
        'Qoldiq suyuqlik va infeksiya.',
        'Salfetkani bir marta ishlating va qorin bo‘shlig‘ida unutib qoldirmang.',
      ),
      phase(
        'closure',
        'Qorinni yopish',
        'needle_holder',
        'Qorin devorini qavatma-qavat tikib yoping.',
        'Tikuv qo‘yilmoqda',
        'To‘g‘ri yopish chandiq sifatini va tiklanishni belgilaydi.',
        'Yara infeksiyasi va chandiq churrasi.',
        'Fassiyani alohida, terini alohida tikish kerak.',
      ),
    ],
    quiz: [
      {
        question: 'O‘tkir appenditsitda birinchi navbatda nima qilinadi?',
        options: ['Darhol antibiotik beriladi', 'Shoshilinch appendektomiya', 'Faqat kuzatuv', 'Og‘riq qoldiruvchi'],
        answer: 1,
        explanation: 'Perforatsiyaning oldini olish uchun shoshilinch appendektomiya ko‘rsatilgan.',
      },
      {
        question: 'Appendiks asosini qanday xavfsiz yopish mumkin?',
        options: ['Faqat qaychi bilan kesish', 'Qisqich va bog‘lash', 'Salfetka bilan bosish', 'Retraktor bilan tortish'],
        answer: 1,
        explanation: 'Asosni qisqich bilan qisib, bog‘lash stump yetishmovchiligini kamaytiradi.',
      },
    ],
  },
  {
    id: 'cholecystitis',
    disease: 'O‘tkir xoletsistit',
    operation: 'Xoletsistektomiya',
    urgency: 'Shoshilinch',
    accent: '#4ade80',
    patient: {
      name: 'Bemor №2',
      age: 58,
      sex: 'Ayol',
      complaint: 'Yog‘li ovqatdan keyin o‘ng yuqori qorinda kuchli og‘riq, ko‘ngil aynishi.',
      history: 'Murphy belgisi musbat. Ilgari o‘t toshlari aniqlangan.',
    },
    vitals: [
      { label: 'HR', value: '96', unit: 'bpm', color: '#fbbf24', state: 'warn' },
      { label: 'SpO₂', value: '96', unit: '%', color: '#38bdf8', state: 'normal' },
      { label: 'BP', value: '132/84', unit: 'mmHg', color: '#fbbf24', state: 'normal' },
      { label: 'Temp', value: '38.1', unit: '°C', color: '#f472b6', state: 'warn' },
    ],
    labs: [
      { label: 'Leykotsitlar', value: '12.8 ming', note: 'yuqori' },
      { label: 'Bilirubin', value: '1.4 mg/dl', note: 'biroz yuqori' },
      { label: 'UZI', value: 'Devori 5 mm', note: 'qalinlashgan' },
    ],
    diagnosis: 'O‘tkir xoletsistit',
    diagnosisNote: 'O‘ng yuqori kvadrant og‘rig‘i, Murphy belgisi va UZI topilmalari asosida.',
    summary:
      'O‘t pufagi yallig‘langan, devori qalinlashgan. Perforatsiya xavfi tufayli xoletsistektomiya o‘tkaziladi.',
    risks: ['O‘t pufagi perforatsiyasi', 'O‘t yo‘llari shikastlanishi', 'Qon ketishi'],
    postOp: [
      'Yog‘ni cheklaydigan parhez tavsiya etiladi.',
      'Jigar fermentlari va bilirubin nazorat qilinadi.',
      'Drenaj holati har kuni tekshiriladi.',
    ],
    pathology: {
      shape: 'sac',
      color: '#9fbf6a',
      position: [0.03, 0.456, -0.012],
      scale: [0.026, 0.02, 0.023],
      label: 'Yallig‘langan o‘t pufagi',
    },
    phases: [
      phase(
        'incision',
        'Kesma',
        'scalpel',
        'O‘ng qovurg‘a ostidan kesma qiling.',
        'Kesma ochilmoqda',
        'Jigar va o‘t pufagiga xavfsiz kirishni ta’minlaydi.',
        'Jigar va qon tomirlarining shikastlanishi.',
        'Kesma qovurg‘a yoyi bo‘ylab, jigar chetidan pastroqda o‘tkaziladi.',
      ),
      phase(
        'expose',
        'O‘t pufagini ko‘rsatish',
        'retractor',
        'Retraktor bilan jigarni yuqoriga tortib, o‘t pufagini oching.',
        'Ko‘rish maydoni ochilmoqda',
        'Calot uchburchagini ko‘rish uchun keng maydon kerak.',
        'Jigar kapsulasining yorilishi.',
        'Jigarni yumshoq, keng retraktor bilan torting.',
      ),
      phase(
        'identify',
        'Pufakni ushlash',
        'forceps',
        'Pufakning infundibulum qismini pinset bilan ushlang.',
        'O‘t pufagi ushlanmoqda',
        'Barqaror ushlash ajratishni osonlashtiradi.',
        'Pufak devorining yorilishi va o‘t to‘kilishi.',
        'Yallig‘langan devorni juda qattiq qismang.',
      ),
      phase(
        'dissect',
        'Calot uchburchagini ajratish',
        'scissors',
        'Calot uchburchagidagi to‘qimalarni qaychi bilan ehtiyotkorlik bilan ajrating.',
        'Calot uchburchagi ajratilmoqda',
        'Kistik yo‘l va arteriyani aniq ko‘rish uchun zarur.',
        'Umumiy o‘t yo‘lining shikastlanishi.',
        'Ajratishda faqat kerakli to‘qimani oling; yo‘llarni aniqlashtiring.',
      ),
      phase(
        'hemostasis',
        'Tomirlarni qisish',
        'hemostat',
        'Kistik arteriya va yo‘lni qisqich bilan qisib, nazorat qiling.',
        'Tomirlar qisilmoqda',
        'Qon ketishi va o‘t oqishini to‘xtatadi.',
        'Tomirning qayta ochilishi.',
        'Qisishdan keyin ishonch hosil qiling: qon va o‘t oqmasligi kerak.',
      ),
      phase(
        'clean',
        'Maydonni tozalash',
        'gauze',
        'Jigar ostidagi maydonni salfetka bilan tozalang.',
        'Maydon tozalanmoqda',
        'Qoldiq suyuqlik infeksiya va yopishqoqlik xavfini oshiradi.',
        'Suyuqlik to‘planishi.',
        'Salfetkani hisobga oling va qorin bo‘shlig‘ida qoldirmang.',
      ),
      phase(
        'closure',
        'Qorinni yopish',
        'needle_holder',
        'Qorin devorini qavatma-qavat tikib yoping.',
        'Tikuv qo‘yilmoqda',
        'To‘g‘ri yopish asoratlar va chandiq sifatini yaxshilaydi.',
        'Yara infeksiyasi va chandiq churrasi.',
        'Fassiya tikuvlari mustahkam va bir tekis bo‘lishi kerak.',
      ),
    ],
    quiz: [
      {
        question: 'Xoletsistektomiyada eng xavfli anatomik soha qaysi?',
        options: ['Calot uchburchagi', 'Kindik sohasi', 'Chov kanali', 'To‘g‘ri ichak'],
        answer: 0,
        explanation: 'Calot uchburchagida kistik yo‘l va arteriya joylashgan; ehtiyotkor ajratish zarur.',
      },
      {
        question: 'O‘tkir xoletsistitda operatsiya maqsadi nima?',
        options: ['Faqat og‘riqni kamaytirish', 'Yallig‘langan o‘t pufagini olib tashlash', 'Oshqozonni yuvish', 'Ichakni qisqartirish'],
        answer: 1,
        explanation: 'Xoletsistektomiya yallig‘langan o‘t pufagini olib tashlab, perforatsiya xavfini bartaraf etadi.',
      },
    ],
  },
  {
    id: 'bowel_obstruction',
    disease: 'Ichak tutilishi',
    operation: 'Laparotomiya va yopishqoqliklarni ajratish',
    urgency: 'Shoshilinch',
    accent: '#f59e0b',
    patient: {
      name: 'Bemor №3',
      age: 67,
      sex: 'Erkak',
      complaint: 'Qorin shishishi, qayt qilish, gaz chiqmasligi va 2 kundan beri ich kelmasligi.',
      history: 'Ilgari qorin operatsiyasi o‘tkazgan. Qorinda kuchli kolikali og‘riq.',
    },
    vitals: [
      { label: 'HR', value: '112', unit: 'bpm', color: '#f87171', state: 'danger' },
      { label: 'SpO₂', value: '95', unit: '%', color: '#fbbf24', state: 'warn' },
      { label: 'BP', value: '106/68', unit: 'mmHg', color: '#fbbf24', state: 'warn' },
      { label: 'Temp', value: '37.8', unit: '°C', color: '#f472b6', state: 'warn' },
    ],
    labs: [
      { label: 'Leykotsitlar', value: '11.6 ming', note: 'yuqori' },
      { label: 'Laktat', value: '2.1 mmol/l', note: 'yuqori' },
      { label: 'KT', value: 'Kengaygan ichak', note: 'o‘tish nuqtasi' },
    ],
    diagnosis: 'Ichak tutilishi (yopishqoqlik)',
    diagnosisNote: 'KTda kengaygan ichak va o‘tish nuqtasi, o‘tmishdagi operatsiya hisobga olinadi.',
    summary:
      'Ichak yopishqoqlik tufayli tutilgan. Ishemiya va perforatsiyaning oldini olish uchun tezkor laparotomiya zarur.',
    risks: ['Ichak ishemiyasi', 'Perforatsiya', 'Suyuqlik va elektrolit yo‘qotish'],
    postOp: [
      'Ichak faoliyati tiklanguncha suyuqlik va elektrolitlar nazorat qilinadi.',
      'Erta mobilizatsiya va peristaltikani rag‘batlantirish.',
      'Qaytalanish belgilarini kuzatish.',
    ],
    pathology: {
      shape: 'loop',
      color: '#c98b6b',
      position: [0, 0.454, 0],
      scale: [0.04, 0.04, 0.012],
      label: 'Kengaygan ichak qovuzlog‘i',
    },
    phases: [
      phase(
        'incision',
        'O‘rta kesma',
        'scalpel',
        'Qorin o‘rtasidan uzun kesma qiling.',
        'Kesma ochilmoqda',
        'Kengaygan ichakni to‘liq ko‘rish uchun keng kirish kerak.',
        'Ichak shikastlanishi va qon ketishi.',
        'Kesma kindikdan yuqori va pastga bir tekis davom etadi.',
      ),
      phase(
        'expose',
        'Ichakni ko‘rsatish',
        'retractor',
        'Retraktor bilan qorin devorini ochib, ichaklarni ko‘rsating.',
        'Ichaklar ko‘rsatilmoqda',
        'O‘tish nuqtasini topish uchun maydon keng bo‘lishi kerak.',
        'Ichakni haddan tashqari tortish.',
        'Ichakni yumshoq ushlang; keskin tortish devorni shikastlaydi.',
      ),
      phase(
        'identify',
        'O‘tish nuqtasini topish',
        'forceps',
        'Pinset bilan kengaygan va toraygan ichak chegarasini toping.',
        'O‘tish nuqtasi aniqlanmoqda',
        'Muammoning aniq joyini bilmasdan ajratish xavfli.',
        'Ichak devorining shikastlanishi.',
        'Kengaygan qismdan toraygan tomonga qarab kuzating.',
      ),
      phase(
        'dissect',
        'Yopishqoqliklarni ajratish',
        'scissors',
        'Yopishqoqliklarni qaychi bilan ehtiyotkorlik bilan ajrating.',
        'Yopishqoqliklar ajratilmoqda',
        'Ichak o‘tishini tiklashning asosiy bosqichi.',
        'Ichak perforatsiyasi va qon ketishi.',
        'Ko‘rish ostida, kichik qadamlar bilan ajrating.',
      ),
      phase(
        'clean',
        'Ichakni bo‘shatish',
        'gauze',
        'Kengaygan ichakni salfetka bilan yumshoq bosib, suyuqlikni oling.',
        'Maydon tozalanmoqda',
        'Bosimni kamaytirish va kontaminatsiyani cheklash.',
        'Ichak devorining yorilishi.',
        'Bosimni asta-sekin tushiring; keskin bo‘shatish xavfli.',
      ),
      phase(
        'hemostasis',
        'Qon ketishini nazorat qilish',
        'hemostat',
        'Qon ketayotgan mayda tomirlarni qisqich bilan qisib to‘xtating.',
        'Qon ketishi to‘xtatilmoqda',
        'Toza maydon keyingi tikuv uchun zarur.',
        'Qayta qon ketish.',
        'Har bir qon ketish nuqtasini alohida nazorat qiling.',
      ),
      phase(
        'closure',
        'Qorinni yopish',
        'needle_holder',
        'Qorin devorini qavatma-qavat tikib yoping.',
        'Tikuv qo‘yilmoqda',
        'To‘g‘ri yopish chandiq churrasi va infeksiya xavfini kamaytiradi.',
        'Yara infeksiyasi va eventratsiya.',
        'Fassiyani keng va mustahkam tikuvlar bilan yoping.',
      ),
    ],
    quiz: [
      {
        question: 'Ichak tutilishida operatsiyaning asosiy maqsadi nima?',
        options: ['Ichakni qisqartirish', 'O‘tish yo‘lini tiklash', 'Oshqozonni yuvish', 'Jigarni olib tashlash'],
        answer: 1,
        explanation: 'Yopishqoqliklarni ajratib, ichak o‘tishini tiklash asosiy maqsaddir.',
      },
      {
        question: 'Qaysi belgi ichak ishemiyasidan xavotir beradi?',
        options: ['Laktat oshishi', 'Ishtaha yaxshilanishi', 'Harorat pasayishi', 'Siydik ko‘payishi'],
        answer: 0,
        explanation: 'Laktat oshishi to‘qima ishemiyasining muhim belgisidir.',
      },
    ],
  },
  {
    id: 'perforated_ulcer',
    disease: 'Oshqozon yarasi perforatsiyasi',
    operation: 'Perforatsiyani yopish (Graham patch)',
    urgency: 'Shoshilinch',
    accent: '#f472b6',
    patient: {
      name: 'Bemor №4',
      age: 49,
      sex: 'Erkak',
      complaint: 'To‘satdan epigastriyda “pichoq sanchilgandek” og‘riq, qorin qotgan.',
      history: 'Uzoq vaqt NSAID qabul qilgan. Qorinda erkin gaz aniqlangan.',
    },
    vitals: [
      { label: 'HR', value: '118', unit: 'bpm', color: '#f87171', state: 'danger' },
      { label: 'SpO₂', value: '96', unit: '%', color: '#38bdf8', state: 'normal' },
      { label: 'BP', value: '98/62', unit: 'mmHg', color: '#f87171', state: 'danger' },
      { label: 'Temp', value: '37.4', unit: '°C', color: '#fbbf24', state: 'warn' },
    ],
    labs: [
      { label: 'Leykotsitlar', value: '16.4 ming', note: 'yuqori' },
      { label: 'Amilaza', value: 'normal', note: 'pankreatit emas' },
      { label: 'Rentgen', value: 'Erkin gaz', note: 'diagonal chiziq' },
    ],
    diagnosis: 'Perforatsiyalangan oshqozon yarasi',
    diagnosisNote: 'To‘satdan boshlangan qattiq epigastral og‘riq va erkin gaz belgisi asosida.',
    summary:
      'Oshqozon yarasi teshilgan, oshqozon tarkibi qorin bo‘shlig‘iga oqmoqda. Shoshilinch yopish va peritonitni tozalash zarur.',
    risks: ['Diffuz peritonit', 'Sepsis', 'Yara yetishmovchiligi'],
    postOp: [
      'Keng spektrli antibiotiklar davom ettiriladi.',
      'Oshqozon himoyasi va NSAIDni to‘xtatish.',
      'Peritonit belgilarini qayta baholash.',
    ],
    pathology: {
      shape: 'ulcer',
      color: '#e8d38a',
      position: [-0.028, 0.45, 0.005],
      scale: [0.015, 0.004, 0.015],
      label: 'Perforatsiya teshigi',
    },
    phases: [
      phase(
        'incision',
        'Yuqori o‘rta kesma',
        'scalpel',
        'Yuqori o‘rta chiziqdan kesma qiling.',
        'Kesma ochilmoqda',
        'Oshqozon va duodenumga tez kirishni ta’minlaydi.',
        'Qon ketishi va jarohat.',
        'Kesma epigastriydan kindik tomon davom etadi.',
      ),
      phase(
        'expose',
        'Oshqozonni ko‘rsatish',
        'retractor',
        'Retraktor bilan jigarni ko‘tarib, oshqozonni ko‘rsating.',
        'Oshqozon ko‘rsatilmoqda',
        'Perforatsiya joyini topish uchun maydon kerak.',
        'Jigar va oshqozon shikastlanishi.',
        'Jigarni yumshoq ushlang; kapsula yorilmasin.',
      ),
      phase(
        'clean',
        'Qorinni yuvish',
        'gauze',
        'Oshqozon tarkibini salfetka bilan tozalab, maydonni yuvib turing.',
        'Qorin bo‘shlig‘i tozalanmoqda',
        'Peritonit rivojlanishini cheklash uchun zarur.',
        'Infeksiyaning tarqalishi.',
        'Toza salfetkalar bilan ishlang va iflos salfetkani darhol almashtiring.',
      ),
      phase(
        'identify',
        'Perforatsiyani topish',
        'forceps',
        'Pinset bilan oshqozon devoridagi teshikni topib, chetlarini ushlang.',
        'Perforatsiya aniqlanmoqda',
        'Teshikning aniq joyi va hajmi yopish usulini belgilaydi.',
        'Teshikning kattalashishi.',
        'Chetlarni juda qattiq ushlamang; to‘qima yirtilishi mumkin.',
      ),
      phase(
        'hemostasis',
        'Qon ketishini nazorat qilish',
        'hemostat',
        'Qon ketayotgan tomirlarni qisqich bilan qisib to‘xtating.',
        'Qon ketishi to‘xtatilmoqda',
        'Toza va quruq maydon tikuv uchun zarur.',
        'Qayta qon ketish.',
        'Qisqichni ko‘rgan joyga qo‘ying, ko‘r-ko‘rona emas.',
      ),
      phase(
        'dissect',
        'Chetlarni tozalash',
        'scissors',
        'Perforatsiya chetlaridagi nekrotik to‘qimani qaychi bilan tozalang.',
        'Chetlar tozalanmoqda',
        'Toza chetlar ishonchli yopilishni ta’minlaydi.',
        'Teshikning kattalashishi.',
        'Faqat shubhali, nekrotik to‘qimani olib tashlang.',
      ),
      phase(
        'closure',
        'Perforatsiyani yopish',
        'needle_holder',
        'Perforatsiyani igna ushlagich bilan tikib, omentum bilan mustahkamlang.',
        'Perforatsiya yopilmoqda',
        'Graham patch usuli oshqozon tarkibining qayta oqishini to‘xtatadi.',
        'Tikuv yetishmovchiligi va qayta perforatsiya.',
        'Tikuvlarni bir tekis qo‘ying va omentum bilan qo‘shimcha mustahkamlang.',
      ),
    ],
    quiz: [
      {
        question: 'Perforatsiyalangan oshqozon yarasida birinchi navbatda nima muhim?',
        options: ['Og‘riqni kamaytirish', 'Perforatsiyani yopish va peritonitni tozalash', 'Faqat parhez', 'Oshqozonni qisqartirish'],
        answer: 1,
        explanation: 'Qorin bo‘shlig‘ini tozalash va perforatsiyani yopish hayot uchun muhim.',
      },
      {
        question: 'Graham patch usulida perforatsiya nima bilan mustahkamlanadi?',
        options: ['Jigar to‘qimasi', 'Omentum', 'Teri', 'Mushak'],
        answer: 1,
        explanation: 'Omentum perforatsiya ustiga qo‘yilib, tikuv bilan mustahkamlanadi.',
      },
    ],
  },
  {
    id: 'inguinal_hernia',
    disease: 'Chov churrasi',
    operation: 'Gernioplastika (Lichtenstein)',
    urgency: 'Rejalashtirilgan',
    accent: '#a78bfa',
    patient: {
      name: 'Bemor №5',
      age: 63,
      sex: 'Erkak',
      complaint: 'O‘ng chov sohasida og‘irlik ko‘tarishda chiqadigan shish va og‘riq.',
      history: 'Shish yotganda yo‘qoladi. Qaytariladigan churra, strangulyatsiya belgisi yo‘q.',
    },
    vitals: [
      { label: 'HR', value: '78', unit: 'bpm', color: '#34d399', state: 'normal' },
      { label: 'SpO₂', value: '98', unit: '%', color: '#38bdf8', state: 'normal' },
      { label: 'BP', value: '126/80', unit: 'mmHg', color: '#fbbf24', state: 'normal' },
      { label: 'Temp', value: '36.7', unit: '°C', color: '#34d399', state: 'normal' },
    ],
    labs: [
      { label: 'Leykotsitlar', value: '7.1 ming', note: 'normal' },
      { label: 'Gemoglobin', value: '14.2 g/dl', note: 'normal' },
      { label: 'UZI', value: 'Churra qopi', note: 'qaytariladigan' },
    ],
    diagnosis: 'O‘ng tomonlama chov churrasi',
    diagnosisNote: 'Qaytariladigan shish va UZI topilmalari asosida. Strangulyatsiya belgisi yo‘q.',
    summary:
      'Chov kanali orqali ichak qismi chiqadi. Asoratlarning oldini olish uchun rejalashtirilgan gernioplastika bajariladi.',
    risks: ['Churra qopining shikastlanishi', 'Qaytalanish', 'Yara infeksiyasi'],
    postOp: [
      'Og‘ir yuk ko‘tarish 4–6 hafta cheklanadi.',
      'Yara holati va shish kuzatiladi.',
      'Qaytalanish belgilari bo‘lsa, shifokorga murojaat.',
    ],
    pathology: {
      shape: 'hernia',
      color: '#c98b6b',
      position: [0.045, 0.449, 0.03],
      scale: [0.021, 0.015, 0.021],
      label: 'Churra qopi',
    },
    phases: [
      phase(
        'incision',
        'Chov kesmasi',
        'scalpel',
        'Chov burmasidan 5–6 sm kesma qiling.',
        'Kesma ochilmoqda',
        'Chov kanaliga to‘g‘ridan-to‘g‘ri kirishni ta’minlaydi.',
        'Qon tomirlari va nerv shikastlanishi.',
        'Kesma chov burmasi bo‘ylab, tomirlardan ehtiyotkorlik bilan o‘tkaziladi.',
      ),
      phase(
        'identify',
        'Churra qopini ushlash',
        'forceps',
        'Churra qopini pinset bilan ushlab, ajratib oling.',
        'Churra qopi ushlanmoqda',
        'Qopni butun holda ajratish qaytalanishni kamaytiradi.',
        'Qopning yorilishi va ichak shikastlanishi.',
        'Qopni ehtiyotkorlik bilan ushlang; ichakni jarohatlamang.',
      ),
      phase(
        'dissect',
        'Qopni ajratish',
        'scissors',
        'Churra qopini qaychi bilan to‘qimalardan ajrating.',
        'Churra qopi ajratilmoqda',
        'Qopni bo‘ynigacha ajratish muhim.',
        'Spermatik tomir va urug‘ yo‘lining shikastlanishi.',
        'Ajratishni ko‘rish ostida, tomirlarni saqlab bajaring.',
      ),
      phase(
        'expose',
        'Kanaldagi maydonni ochish',
        'retractor',
        'Retraktor bilan chov kanalini ochib, orqa devorini ko‘rsating.',
        'Chov kanali ochilmoqda',
        'Mesh joylashtirish uchun tekis maydon kerak.',
        'Nerv va tomirlarning cho‘zilishi.',
        'Retraktorni yumshoq qo‘ying, nervlarni bosmasin.',
      ),
      phase(
        'hemostasis',
        'Qon ketishini nazorat qilish',
        'hemostat',
        'Mayda qon ketish nuqtalarini qisqich bilan qisib to‘xtating.',
        'Qon ketishi to‘xtatilmoqda',
        'Quruq maydon mesh fiksatsiyasini ishonchli qiladi.',
        'Gematoma va infeksiya.',
        'Qon ketishini to‘liq to‘xtatmasdan mesh qo‘ymang.',
      ),
      phase(
        'closure',
        'Meshni fiksatsiya qilish',
        'needle_holder',
        'Meshni chov kanalining orqa devoriga tikib mustahkamlang.',
        'Mesh fiksatsiya qilinmoqda',
        'Lichtenstein usulida mesh qaytalanishni sezilarli kamaytiradi.',
        'Meshning siljishi va qaytalanish.',
        'Meshni tarangliksiz, tekis joylashtiring.',
      ),
      phase(
        'clean',
        'Yopish va bog‘lam',
        'gauze',
        'Maydonni salfetka bilan tozalab, steril bog‘lam qo‘ying.',
        'Bog‘lam qo‘yilmoqda',
        'Toza yara va himoya qoplamasi infeksiyani kamaytiradi.',
        'Yara infeksiyasi.',
        'Bog‘lam quruq va steril bo‘lishi kerak.',
      ),
    ],
    quiz: [
      {
        question: 'Lichtenstein operatsiyasida nima ishlatiladi?',
        options: ['Faqat tikuv', 'Mesh', 'Suyak sementi', 'Drenaj'],
        answer: 1,
        explanation: 'Lichtenstein usulida mesh chov kanali orqa devoriga fiksatsiya qilinadi.',
      },
      {
        question: 'Churra qopini ajratishda nimani saqlash muhim?',
        options: ['Spermatik tomir va urug‘ yo‘li', 'Teri osti yog‘i', 'Qorin pardasi', 'Oshqozon'],
        answer: 0,
        explanation: 'Spermatik tomirlar va urug‘ yo‘li shikastlanmasligi kerak.',
      },
    ],
  },
];

export function getClinicalCase(id: string | null | undefined): ClinicalCase | undefined {
  if (!id) return undefined;
  return CLINICAL_CASES.find((item) => item.id === id);
}

export function getPhaseIndex(caseData: ClinicalCase, instrument: SurgicalInstrumentId): number {
  return caseData.phases.findIndex((item) => item.instrument === instrument);
}
