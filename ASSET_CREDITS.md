# SurgiMotion 3D — 3D Modellar va Kutubxonalar Litsenziyalari (ASSET CREDITS)

## 1. 3D Inson Anatomiyasi Modellari (`public/models/anatomy/*.glb`)
- **Asl manba:** BodyParts3D 4.0 / Anatomography, © The Database Center for Life Science (DBCLS).
  - Ilmiy maqola: Mitsuhashi et al., *"BodyParts3D: 3D structure database for anatomical concepts"*, Nucleic Acids Research 37 (2009), D782–D785. DOI: `10.1093/nar/gkn613`.
  - Rasmiy sayt: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
- **Litsenziya:** Creative Commons Attribution 4.0 International (**CC BY 4.0**).
- **GLB tayyorlash va tuzilmalarni guruhlash:** OrganUI ochiq manbali loyihalari (`organui/skeleton-3d`, `muscles-3d`, `brain-3d`, `heart-3d`, `vessels-3d`, `lungs-3d`, `esophagus-3d`, `liver-3d`, `stomach-3d`, `intestines-3d`, `kidneys-3d`, `bladder-3d`) — MIT kod litsenziyasi.
- **SurgiMotion 3D ichidagi o‘zgarishlar:** Mavjud GLB modellar `manifest.json` transformatsiya parametrlari orqali skelet koordinata tizimiga qayta birlashtirildi; PBR materiallar, fiziologik animatsiyalar, alohida ingichka/yo‘g‘on ichak mesh filtrlari va oshqozon modelidan taloq/pankreas ta’limiy mesh ko‘rinishlari qo‘shildi.

## 2. 3D Skeletli Qo‘l Modellari (`public/models/hands/left.glb`, `right.glb`)
- **Manba:** Immersive Web / W3C WebXR Input Profiles (`immersive-web/webxr-input-profiles`, `packages/assets/profiles/generic-hand/`).
- **Muallif / Litsenziya:** © 2019 Amazon — **MIT License**.
- **SurgiMotion 3D ichidagi foydalanish:** MediaPipe 21 nuqtali qo‘l kuzatuvi ma’lumotlari bilan oldinga kinematika orqali boshqariladi va jarrohlik yengi qo‘shildi.

## 3. Operatsiya Xonasi Muhiti (HDRI) (`public/models/env/studio_small_08_1k.hdr`)
- **Manba:** Poly Haven — “Studio Small 08” (https://polyhaven.com/a/studio_small_08).
- **Litsenziya:** **CC0 1.0 Universal** (public domain). Hech qanday atribut talab qilinmaydi; minnatdorchilik uchun keltirilmoqda.
- **SurgiMotion 3D ichidagi foydalanish:** `Environment` orqali device, po‘lat asboblar, shisha va teri yuzalarida fizik jihatdan to‘g‘ri akslanish (reflection) va yumshoq studiya yorug‘ligi berish uchun 1K HDR sifatida ishlatiladi. Sahna fonida ko‘rsatilmaydi.

## 4. Haqiqiy Inson Teri Modeli (`public/models/human/patient.glb`)
- **Manba:** MakeHuman Community — MakeHuman 1.2 `hm08` asosiy tana modeli (`base.obj`), © MakeHuman Team — **CC0 1.0 Universal** (public domain). https://www.makehumancommunity.org/
- **SurgiMotion 3D ichidagi o‘zgarishlar:** `tools/build-patient.mjs` orqali faqat tana yuzasi ajratildi, qo‘llar operatsiya stoliga yaqinlashtirildi, oyoq va qorin yuzasi yotgan holatga moslashtirildi, skelet/anatomiya koordinata tizimiga o‘tqazildi va UV bilan GLB sifatida saqlandi.
- **Teri teksturasi:** `src/utils/patientSkin.ts` model UV xaritasiga 3D fazoda teri rangi, kiprik/qosh, lab, kindik, areola va yod preparati izlarini real vaqtda yozadi; tashqi tasvir fayli talab qilinmaydi.

## 5. Kompyuter Ko‘rishi va UI Kutubxonalari
- **MediaPipe Tasks Vision (`@mediapipe/tasks-vision`) & `hand_landmarker.task` & WASM:** Apache License 2.0 (Google).
- **React, Three.js, React Three Fiber, Drei, Tailwind CSS, Framer Motion, Lucide React:** MIT / ISC litsenziyalari.
