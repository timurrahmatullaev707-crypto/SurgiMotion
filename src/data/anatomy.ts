import type { AnatomyLayerId, AnatomyOrganId } from '../types';

export interface AnatomyLayerInfo {
  id: AnatomyLayerId;
  label: string;
  shortLabel: string;
  color: string;
  description: string;
  organs: AnatomyOrganId[];
}

export interface AnatomyOrganInfo {
  id: AnatomyOrganId;
  layer: AnatomyLayerId;
  modelUrl: string;
  nameUz: string;
  nameLat: string;
  summary: string;
  facts: string[];
  /** Optional mesh-name filter when two anatomical organs share a GLB file (e.g. small vs large intestine). */
  meshFilter?: 'small_intestine' | 'large_intestine' | 'spleen' | 'pancreas';
  /** Exact position & scale in skeleton coordinate space (computed from BodyParts3D manifests). */
  position: [number, number, number];
  scale: number;
  /** Camera focus target offset in Atlas space when inspecting/isolating this organ. */
  focusY: number;
  focusZoom: number;
}

const SKEL_CX = -0.667999267578125;
const SKEL_CY = -109.74665069580078;
const SKEL_CZ = 817.0244853496552;
const SKEL_S = 0.0025;

function relTransform(cx: number, cy: number, cz: number, s: number): { position: [number, number, number]; scale: number } {
  return {
    position: [(cx - SKEL_CX) * SKEL_S, (cz - SKEL_CZ) * SKEL_S, -(cy - SKEL_CY) * SKEL_S],
    scale: SKEL_S / s,
  };
}

export const ANATOMY_LAYERS: AnatomyLayerInfo[] = [
  {
    id: 'external',
    label: 'Tashqi tana qatlami',
    shortLabel: 'Tashqi tana',
    color: '#eab696',
    description: 'Inson tanasining tashqi konturi va teri qoplami — tana proporsiyalarini va ichki tizimlar joylashuvini yaxlit ko‘rish imkonini beradi.',
    organs: ['external_body'],
  },
  {
    id: 'muscular',
    label: 'Mushak tizimi',
    shortLabel: 'Mushaklar',
    color: '#e11d48',
    description: 'Skelet mushaklari suyaklarga birikib, tana harakati, muvozanat va ichki a’zolar himoyasini ta’minlaydi.',
    organs: ['muscles'],
  },
  {
    id: 'skeletal',
    label: 'Skelet tizimi',
    shortLabel: 'Skelet',
    color: '#e2e8f0',
    description: '206 ta suyakdan iborat tayanch-harakat tizimi: bosh suyagi, umurtqa pog‘onasi, qovurg‘alar, chanoq va qo‘l-oyoq suyaklari.',
    organs: ['skeleton'],
  },
  {
    id: 'cardiovascular',
    label: 'Yurak-qon tomir tizimi',
    shortLabel: 'Qon tomir',
    color: '#ef4444',
    description: 'Yurak, arteriyalar va venalar orqali kislorod hamda oziq moddalarni barcha to‘qimalarga yetkazib beradi.',
    organs: ['heart', 'vessels'],
  },
  {
    id: 'respiratory',
    label: 'Nafas olish tizimi',
    shortLabel: 'Nafas',
    color: '#fb7185',
    description: 'Traxeya, bronxlar va o‘pkalar orqali organizm bilan tashqi muhit o‘rtasida gaz almashinuvini amalga oshiradi.',
    organs: ['lungs'],
  },
  {
    id: 'digestive',
    label: 'Hazm qilish tizimi',
    shortLabel: 'Hazm',
    color: '#f59e0b',
    description: 'Qizilo‘ngach, oshqozon, jigar, ingichka va yo‘g‘on ichaklar oziq moddalarni parchalash hamda so‘rilishini ta’minlaydi.',
    organs: ['esophagus', 'liver', 'stomach', 'spleen', 'pancreas', 'small_intestine', 'large_intestine'],
  },
  {
    id: 'urinary',
    label: 'Siydik chiqarish tizimi',
    shortLabel: 'Buyrak',
    color: '#a855f7',
    description: 'Buyraklar, siydik naylari va qovuq qonni moddalar almashinuvi chiqindilaridan tozalaydi.',
    organs: ['kidneys', 'bladder'],
  },
  {
    id: 'nervous',
    label: 'Markaziy asab tizimi',
    shortLabel: 'Miya',
    color: '#38bdf8',
    description: 'Bosh miya fikrlash, sezgi, harakat koordinatsiyasi va barcha tizimlar boshqaruvini amalga oshiradi.',
    organs: ['brain'],
  },
];

const MUSCLE_TRANSFORM = relTransform(-0.65699768, -97.01134777, 816.87218761, 0.004);
const INTESTINE_TRANSFORM = relTransform(-4.6505, -104.1059, 917.2185, 0.012);

export const ANATOMY_ORGANS: Record<AnatomyOrganId, AnatomyOrganInfo> = {
  external_body: {
    id: 'external_body',
    layer: 'external',
    modelUrl: '/models/anatomy/muscles.glb',
    nameUz: 'Tashqi tana (Teri qoplami)',
    nameLat: 'Integumentum commune',
    summary: 'Tana proporsiyalarini aks ettiruvchi tashqi qobiq qatlami: bosh, bo‘yin, ko‘krak, qorin, qo‘l va oyoqlarning anatomik konturlari.',
    facts: [
      'Teri inson tanasidagi eng katta organ bo‘lib, tashqi ta’sirlardan himoya qiladi.',
      'Shaffoflik slayderi yordamida tashqi qatlam ortidagi mushak va ichki a’zolarni ko‘rish mumkin.',
    ],
    position: MUSCLE_TRANSFORM.position,
    scale: MUSCLE_TRANSFORM.scale * 1.028,
    focusY: 0.25,
    focusZoom: 4.1,
  },
  skeleton: {
    id: 'skeleton',
    layer: 'skeletal',
    modelUrl: '/models/anatomy/skeleton.glb',
    nameUz: 'Inson skeleti',
    nameLat: 'Systema skeletale',
    summary: 'Inson tanasining qattiq tayanch karkasi bo‘lib, hayotiy muhim ichki a’zolarni himoya qiladi va mineral tuzlar (kalsiy, fosfor) zaxirasini saqlaydi.',
    facts: [
      'Katta yoshli insonda odatda 206 ta suyak mavjud.',
      'Bosh suyagi bosh miyani, ko‘krak qafasi esa yurak va o‘pkani himoyalaydi.',
      'Umurtqa pog‘onasi bo‘yin, ko‘krak, bel, dumg‘aza va dum qismlaridan iborat.',
    ],
    ...relTransform(SKEL_CX, SKEL_CY, SKEL_CZ, SKEL_S),
    focusY: 0.25,
    focusZoom: 3.9,
  },
  muscles: {
    id: 'muscles',
    layer: 'muscular',
    modelUrl: '/models/anatomy/muscles.glb',
    nameUz: 'Skelet mushaklari',
    nameLat: 'Systema musculare',
    summary: 'Skelet suyaklariga paylar orqali birikkan ko‘ndalang-targ‘il mushaklar qisqarishi natijasida bo‘g‘imlarda harakat yuzaga keladi.',
    facts: [
      'Inson tanasida 600 dan ortiq skelet mushaklari bor.',
      'Katta ko‘krak, deltasimon, to‘rt boshli son va to‘g‘ri qorin mushaklari asosiy guruhlardandir.',
      'Mushaklar tana haroratini saqlashda ham muhim rol o‘ynaydi.',
    ],
    ...MUSCLE_TRANSFORM,
    focusY: 0.25,
    focusZoom: 3.9,
  },
  brain: {
    id: 'brain',
    layer: 'nervous',
    modelUrl: '/models/anatomy/brain.glb',
    nameUz: 'Bosh miya',
    nameLat: 'Encephalon',
    summary: 'Markaziy asab tizimining oliy bo‘limi. Peshona, tepa, chakka va ensa bo‘laklari sezgi, nutq, xotira hamda ixtiyoriy harakatlarni boshqaradi.',
    facts: [
      'Katta yarim sharlar po‘stlog‘ida milliardlab neyronlar o‘zaro sinapslar hosil qiladi.',
      'Gippokamp yangi xotiralarni shakllantirish va fazoviy mo‘ljal olishda ishtirok etadi.',
      'Tana vaznining ~2% ini tashkil etsa-da, kislorodning ~20% ini sarflaydi.',
    ],
    ...relTransform(-0.5235, -79.67385, 1547.48, 0.02),
    focusY: 1.56,
    focusZoom: 1.25,
  },
  heart: {
    id: 'heart',
    layer: 'cardiovascular',
    modelUrl: '/models/anatomy/heart.glb',
    nameUz: 'Yurak',
    nameLat: 'Cor',
    summary: 'To‘rt kamerali (o‘ng va chap bo‘lmachalar, o‘ng va chap qorinchalar) mushakli a’zo bo‘lib, qonni kichik va katta qon aylanish doiralariga haydaydi.',
    facts: [
      'Tinch holatda daqiqasiga o‘rtacha 60–80 marta uradi.',
      'Chap qorincha devori eng qalin bo‘lib, qonni aortaga kuchli bosim bilan haydaydi.',
      'Koronar arteriyalar yurak mushagining o‘zini kislorod bilan ta’minlaydi.',
    ],
    ...relTransform(21.5438, -113.22495, 1245.64, 0.02),
    focusY: 0.92,
    focusZoom: 1.25,
  },
  vessels: {
    id: 'vessels',
    layer: 'cardiovascular',
    modelUrl: '/models/anatomy/vessels.glb',
    nameUz: 'Magistral qon tomirlar',
    nameLat: 'Vasa sanguinea',
    summary: 'Aorta, uyqu, o‘mrov osti, yonbosh arteriyalari hamda yuqori va pastki kovak venalardan iborat yopiq qon aylanish tarmog‘i.',
    facts: [
      'Arteriyalar qonni yurakdan a’zolarga, venalar esa a’zolardan yurakka olib keladi.',
      'Aorta inson tanasidagi eng yirik arteriya hisoblanadi.',
      'O‘pka arteriyasi venoz qonni gaz almashinuvi uchun o‘pkalarga olib boradi.',
    ],
    ...relTransform(0.0025, -95.36285, 739.6817, 0.004),
    focusY: 0.65,
    focusZoom: 2.5,
  },
  lungs: {
    id: 'lungs',
    layer: 'respiratory',
    modelUrl: '/models/anatomy/lungs.glb',
    nameUz: 'O‘pkalar va bronxlar',
    nameLat: 'Pulmones et bronchi',
    summary: 'Ko‘krak qafasida joylashgan juft nafas olish a’zosi. O‘ng o‘pka 3 ta, chap o‘pka esa yurak joylashuvi sababli 2 ta bo‘lakdan iborat.',
    facts: [
      'Alveolalar devori orqali kislorod qonga o‘tadi, karbonat angidrid esa chiqariladi.',
      'Diafragma va qovurg‘alararo mushaklar nafas olish va chiqarishni ta’minlaydi.',
      'Bronxial daraxt havoni isitib, namlab va tozalab alveolalarga yetkazadi.',
    ],
    ...relTransform(-0.137, -106.13425, 1255.975, 0.018),
    focusY: 0.94,
    focusZoom: 1.55,
  },
  esophagus: {
    id: 'esophagus',
    layer: 'digestive',
    modelUrl: '/models/anatomy/esophagus.glb',
    nameUz: 'Qizilo‘ngach va traxeya sohasi',
    nameLat: 'Oesophagus',
    summary: 'Halqumni oshqozon bilan bog‘laydigan mushakli naycha. Peristaltik to‘lqinlar yordamida ovqat luqmasini oshqozonga o‘tkazadi.',
    facts: [
      'Uzunligi katta odamda taxminan 25 sm atrofida bo‘ladi.',
      'Ko‘krak qafasida traxeyaning orqa tomonida joylashadi.',
      'Pastki sfinkter oshqozon shirasining qaytib chiqishini cheklaydi.',
    ],
    ...relTransform(27.55615, -118.62345, 1223.5295, 0.01),
    focusY: 0.9,
    focusZoom: 1.55,
  },
  liver: {
    id: 'liver',
    layer: 'digestive',
    modelUrl: '/models/anatomy/liver.glb',
    nameUz: 'Jigar va o‘t pufagi',
    nameLat: 'Hepar et vesica biliaris',
    summary: 'Organizmdagi eng yirik ichki bez. Moddalar almashinuvi, zaharli moddalarni zararsizlantirish va yog‘larni hazm qilish uchun o‘t ishlab chiqarishda qatnashadi.',
    facts: [
      'Qorin bo‘shlig‘ining o‘ng yuqori qismida, diafragma ostida joylashgan.',
      'O‘t pufagi jigarda ishlab chiqarilgan o‘tni to‘playdi va o‘n ikki barmoqli ichakka uzatadi.',
      'Darvoza venasi orqali ichaklardan kelgan oziq moddalarga boy qonni qabul qiladi.',
    ],
    ...relTransform(-10.3486, -122.87085, 1101.36, 0.02),
    focusY: 0.61,
    focusZoom: 1.45,
  },
  stomach: {
    id: 'stomach',
    layer: 'digestive',
    modelUrl: '/models/anatomy/stomach.glb',
    nameUz: 'Oshqozon va me’da osti bezi',
    nameLat: 'Gaster (Ventriculus)',
    summary: 'Hazm tizimining kengaygan qismi bo‘lib, oziqni mexanik aralashtiradi va xlorid kislota hamda fermentlar ta’sirida boshlang‘ich kimyoviy hazmni bajaradi.',
    facts: [
      'Oshqozon osti bezi (pankreas) hazm fermentlari va insulin gormonini ishlab chiqaradi.',
      'Taloq oshqozonning chap tomonida joylashib, immun va qon tizimida qatnashadi.',
      'Oziq massasi oshqozondan o‘n ikki barmoqli ichakka o‘tadi.',
    ],
    ...relTransform(26.1783, -121.87445, 1126.71, 0.02),
    focusY: 0.66,
    focusZoom: 1.4,
  },
  spleen: {
    id: 'spleen',
    layer: 'digestive',
    modelUrl: '/models/anatomy/stomach.glb',
    meshFilter: 'spleen',
    nameUz: 'Taloq',
    nameLat: 'Lien (Splen)',
    summary: 'Oshqozonning chap tomonida joylashgan limfoid organ. Qon hujayralarini qayta ishlash, immun javob va zahiraviy qon almashinuvida qatnashadi.',
    facts: [
      'Eski eritrotsitlar taloqda filtrlanadi.',
      'Limfotsitlar immun javobni shakllantirishga yordam beradi.',
      'Oshqozon a’zolari atlasidagi mavjud modelda alohida qism sifatida ko‘rsatiladi.',
    ],
    ...relTransform(26.1783, -121.87445, 1126.71, 0.02),
    focusY: 0.66,
    focusZoom: 1.4,
  },
  pancreas: {
    id: 'pancreas',
    layer: 'digestive',
    modelUrl: '/models/anatomy/stomach.glb',
    meshFilter: 'pancreas',
    nameUz: 'Oshqozon osti bezi',
    nameLat: 'Pancreas',
    summary: 'Hazm fermentlari va insulin, glyukagon gormonlarini ishlab chiqaruvchi qo‘sh vazifali bez.',
    facts: [
      'Tashqi sekretsiya hazm fermentlarini o‘n ikki barmoqli ichakka yuboradi.',
      'Ichki sekretsiya qon shakarligi darajasini tartibga soladi.',
      'Anatomik atlasning oshqozon modelidagi mavjud mesh sifatida ko‘rsatiladi.',
    ],
    ...relTransform(26.1783, -121.87445, 1126.71, 0.02),
    focusY: 0.66,
    focusZoom: 1.4,
  },
  small_intestine: {
    id: 'small_intestine',
    layer: 'digestive',
    modelUrl: '/models/anatomy/intestines.glb',
    meshFilter: 'small_intestine',
    nameUz: 'Ingichka ichak',
    nameLat: 'Intestinum tenue',
    summary: 'O‘n ikki barmoqli, och va yonbosh ichaklardan tashkil topgan bo‘lib, oziq moddalarning asosiy qismi shu yerda parchalanadi va qonga so‘riladi.',
    facts: [
      'Uzunligi katta insonda o‘rtacha 5–6 metrni tashkil etadi.',
      'Shilliq qavatidagi vorsinkalar va mikrovorsinkalar so‘rilish yuzasini keskin oshiradi.',
      'O‘n ikki barmoqli ichakka o‘t va me’da osti bezi shiralari quyiladi.',
    ],
    ...INTESTINE_TRANSFORM,
    focusY: 0.21,
    focusZoom: 1.55,
  },
  large_intestine: {
    id: 'large_intestine',
    layer: 'digestive',
    modelUrl: '/models/anatomy/intestines.glb',
    meshFilter: 'large_intestine',
    nameUz: 'Yo‘g‘on ichak',
    nameLat: 'Intestinum crassum',
    summary: 'Ko‘r ichak, ko‘tariluvchi, ko‘ndalang, tushuvchi, sigmasimon chambar ichak va to‘g‘ri ichakdan iborat; suv va elektrolitlarni qayta so‘radi.',
    facts: [
      'Uzunligi taxminan 1.5 metr atrofida bo‘lib, qorin bo‘shlig‘i chetlarida ramka shaklida joylashadi.',
      'Foydali ichak mikroflorasi K va B guruh vitaminlarini sintez qilishda yordam beradi.',
    ],
    ...INTESTINE_TRANSFORM,
    focusY: 0.21,
    focusZoom: 1.65,
  },
  kidneys: {
    id: 'kidneys',
    layer: 'urinary',
    modelUrl: '/models/anatomy/kidneys.glb',
    nameUz: 'Buyraklar va siydik naylari',
    nameLat: 'Renes et ureteres',
    summary: 'Qorin parda orti bo‘shlig‘ida joylashgan juft a’zo. Qon plazmasini filtrlab, ortiqcha suv, tuzlar va azotli chiqindilarni siydik ko‘rinishida ajratadi.',
    facts: [
      'Har bir buyrakda taxminan 1 millionga yaqin nefron mavjud.',
      'O‘ng buyrak jigar sababli chap buyrakdan bir oz pastroqda joylashadi.',
      'Qon bosimini va kislota-ishqor muvozanatini tartibga solishda ishtirok etadi.',
    ],
    ...relTransform(1.4038, -89.9492, 950.8215, 0.025),
    focusY: 0.29,
    focusZoom: 1.5,
  },
  bladder: {
    id: 'bladder',
    layer: 'urinary',
    modelUrl: '/models/anatomy/bladder.glb',
    nameUz: 'Siydik pufagi (qovuq)',
    nameLat: 'Vesica urinaria',
    summary: 'Kichik chanoq bo‘shlig‘ida joylashgan mushakli rezervuor bo‘lib, buyraklardan siydik naylari orqali kelgan siydikni vaqtincha to‘playdi.',
    facts: [
      'Devoridagi silliq mushak (detruzor) bo‘shashganda kengayib, 400–500 ml gacha sig‘adi.',
      'Qovuq simfizi orqasida joylashgan.',
    ],
    ...relTransform(-0.66465, -81.7394, 822.937, 0.02),
    focusY: 0.01,
    focusZoom: 1.35,
  },
};

export const SUBSTRUCTURE_LABELS_UZ: Record<string, string> = {
  'frontal-bone': 'Peshona suyagi (Os frontale)',
  'occipital-bone': 'Ensa suyagi (Os occipitale)',
  'left-parietal-bone': 'Chap tepa suyagi',
  'right-parietal-bone': 'O‘ng tepa suyagi',
  'body-of-sternum': 'To‘sh suyagi tanasi (Sternum)',
  'manubrium-of-sternum': 'To‘sh suyagi dastasi',
  sacrum: 'Dumg‘aza suyagi (Sacrum)',
  'left-atrium': 'Chap bo‘lmacha (Atrium sinistrum)',
  'right-atrium': 'O‘ng bo‘lmacha (Atrium dextrum)',
  'left-ventricle': 'Chap qorincha (Ventriculus sinister)',
  'right-ventricle': 'O‘ng qorincha (Ventriculus dexter)',
  'ventricular-wall': 'Qorincha mushak devori (Miokard)',
  'ascending-aorta': 'Ko‘tariluvchi aorta',
  'aortic-arch': 'Aorta ravoqchasi',
  'thoracic-aorta': 'Ko‘krak aortasi',
  'descending-aorta': 'Tushuvchi aorta',
  'pulmonary-trunk': 'O‘pka poyasi (Truncus pulmonalis)',
  'superior-vena-cava': 'Yuqori kovak vena',
  'left-coronary': 'Chap toj arteriya',
  'carotid-arteries': 'Uyqu arteriyalari',
  'jugular-veins': 'Bo‘yinturuq venalari',
  liver: 'Jigar parenximasi',
  gallbladder: 'O‘t pufagi (Vesica biliaris)',
  portal: 'Darvoza venasi (Vena portae)',
  'hepatic-veins': 'Jigar venalari',
  stomach: 'Oshqozon (Gaster)',
  esophagus: 'Qizilo‘ngach (Oesophagus)',
  duodenum: 'O‘n ikki barmoqli ichak (Duodenum)',
  jejunum: 'Och ichak (Jejunum)',
  ileum: 'Yonbosh ichak (Ileum)',
  appendix: 'Chuvalchangsimon o‘simta (Appendix)',
  'ascending-colon': 'Ko‘tariluvchi chambar ichak',
  'transverse-colon': 'Ko‘ndalang chambar ichak',
  'descending-colon': 'Tushuvchi chambar ichak',
  rectum: 'To‘g‘ri ichak (Rectum)',
  spleen: 'Taloq (Splen)',
  pancreas: 'Oshqozon osti bezi (Pancreas)',
  'right-kidney': 'O‘ng buyrak',
  'left-kidney': 'Chap buyrak',
  'right-ureter': 'O‘ng siydik nayi',
  'left-ureter': 'Chap siydik nayi',
  'left-frontal': 'Chap peshona bo‘lagi',
  'right-frontal': 'O‘ng peshona bo‘lagi',
  'left-parietal': 'Chap tepa bo‘lagi',
  'right-parietal': 'O‘ng tepa bo‘lagi',
  'left-temporal': 'Chap chakka bo‘lagi',
  'right-temporal': 'O‘ng chakka bo‘lagi',
  'left-occipital': 'Chap ensa bo‘lagi',
  'right-occipital': 'O‘ng ensa bo‘lagi',
  'left-hippocampus': 'Chap gippokamp',
  'right-hippocampus': 'O‘ng gippokamp',
  trachea: 'Traxeya (Nafas yo‘li)',
  'main-bronchi': 'Asosiy bronxlar',
};

export const QUIZ_ORGAN_IDS: AnatomyOrganId[] = [
  'brain',
  'heart',
  'lungs',
  'liver',
  'stomach',
  'small_intestine',
  'large_intestine',
  'kidneys',
  'bladder',
];
