# SurgiMotion 3D — Tizim Arxitekturasi

## Papka tuzilmasi

```text
public/
  models/
    hand_landmarker.task        # MediaPipe Hand Landmarker modeli
    anatomy/*.glb               # 12 ta BodyParts3D (CC BY 4.0) anatomik model
    hands/left.glb, right.glb   # WebXR (MIT) skeletli qo‘l modellari
  wasm/                         # Lokal MediaPipe Tasks Vision WASM fayllari
src/
  hand-tracking/                # Kamera oqimi, Web Worker va LandmarkerSession
  hooks/                        # Fizika/simulyatsiya dvigateli va klaviatura+sichqoncha zaxirasi
  simulation/                   # Real ko‘rsatkichlar asosida baholash (scoring.ts)
  data/                         # Anatomiya ma’lumotlari va koordinatsiya mashqi konfiguratsiyasi
  utils/                        # Matematika, barmoq bukilishi, ishora klassifikatsiyasi
  types/                        # Barcha asosiy TypeScript interfeyslari
  components/
    3d/                         # R3F sahna, AnatomyAtlas, HandModel, OperatingRoom, Tools
    anatomy/                    # Qatlamlar, a’zolar inspektori va bilim sinovi paneli
    assistant/                  # Lokal ta’limiy AI yordamchi
    camera/                     # Jonli kamera ko‘rinishi va kalibrlash oynasi
    controls/                   # Sozlamalar va adaptiv sifat paneli
    dashboard/                  # Header, StatusPanel, TaskPanel, WelcomeScreen, ResultsPanel
    training/                   # TrainingHUD va 10 bosqichli DemoPresentation
```

## Asosiy ma’lumotlar oqimi

1. **Kamera va kuzatuv (`useHandTracker`)**:
   - `getUserMedia` orqali lokal video oqimi olinadi; video hech qachon serverga yuborilmaydi.
   - `OffscreenCanvas` (yoki zaxira `<canvas>`) `mirrored` holatiga ko‘ra gorizontal aks ettirilib, `handTracking.worker.ts` ga `ImageBitmap` sifatida uzatiladi.
   - `LandmarkerSession` ikkala qo‘l uchun 21 ta nuqta (`landmarks`) va `worldLandmarks` ni qaytaradi.
2. **Simulyatsiya dvigateli (`useSimulationEngine`)**:
   - 60 FPS `requestAnimationFrame` siklida kalibrlangan koordinatalar eksponensial silliqlash bilan 3D fazoga o‘tkaziladi.
   - `WorldState` mutable ref da saqlanadi; React UI esa ~8 Hz chastotada (`UISnapshot`) yangilanadi — bu React qayta chizilishlarini minimallashtiradi.
3. **3D Vizualizatsiya (`SurgicalScene`)**:
   - `Anatomiya` va `Bilim sinovi` bo‘limlarida `AnatomyAtlas` BodyParts3D manifest koordinatalaridan foydalanib barcha organlarni aniq fazoviy moslikda ko‘rsatadi.
   - `Koordinatsiya` bo‘limida operatsiya muhiti, jarrohlik asboblari va halqa ko‘chirish mashqi ishlaydi.
   - `WebGL` mavjud bo‘lmasa, `Canvas2DFallback` avtomatik ishga tushadi.
