# SurgiMotion 3D — Tibbiy Ta’lim va Anatomiya Simulyatori

**SurgiMotion 3D** — veb-kamera orqali real vaqtda ikki qo‘l kuzatuviga asoslangan interaktiv 3D inson anatomiyasi laboratoriyasi va noinvaziv tibbiy ta’lim simulyatori.

> **Muhim eslatma:** Ushbu dastur faqat ta’limiy simulyator bo‘lib, haqiqiy klinik amaliyot, tibbiy tashxis, davolash yoki professional tibbiy sertifikatlash o‘rnini bosmaydi.

## Asosiy imkoniyatlar
- **3D Inson Anatomiyasi Laboratoriyasi:** BodyParts3D (CC BY 4.0) asosidagi 12 ta ilmiy 3D model, 8 ta tizim qatlami (Tashqi tana, Mushaklar, Skelet, Yurak-qon tomir, Nafas olish, Hazm qilish, Siydik chiqarish, Markaziy asab tizimi), alohida tanlanadigan ingichka va yo‘g‘on ichaklar, real vaqtli kesma tekisligi (`Sagittal`, `Frontal`, `Gorizontal`), yonma-yon 3D taqqoslash, tekshiruv maydoni va jonli fiziologik animatsiyalar.
- **Real vaqtli ikki qo‘l kuzatuvi:** MediaPipe Hand Landmarker (Web Worker + GPU/CPU delegate) yordamida har bir qo‘l uchun 21 ta nuqta, barmoq bukilishi, chimchilash, ochiq kaft, ko‘rsatish va musht ishoralari, 3D modelni aylantirish/yaqinlashtirish hamda menyuni boshqarish.
- **Skeletli 3D qo‘l modellari:** W3C WebXR (MIT) asosidagi chap va o‘ng 3D qo‘llar hamda kuzatuv yo‘qolganda xavfsiz ogohlantirish holati.
- **“Ikki qo‘l koordinatsiyasi” mashqi:** Noinvaziv ta’limiy tibbiy asboblar (`Pinset`, `Tibbiy qaychi`, `Tibbiy qisqich`, `Tekshiruv zondi`) bilan halqalarni maqsad ustunchalariga joylashtirish, to‘qnashuvni aniqlash va haqiqiy ko‘rsatkichlar asosida baholash.
- **Bilim sinovi va Ta’limiy AI Yordamchi:** A’zoni topish testi va API kalitsiz ishlaydigan lokal o‘zbekcha ta’limiy yordamchi.
- **Klinik amaliyot rejimi:** 5 ta rotatsiyali kasallik holati — bemor kartasi, tashxis, davolash yo‘li, bosqichma-bosqich operatsiya va yakuniy mini-tekshiruv. Har bir holatda 7 ta asbob ishlatiladi va keyingi bosqich faqat joriysi bajarilgach ochiladi.

## O‘rnatish va ishga tushirish (Windows 11)

Talablar: **Node.js 20+**, zamonaviy brauzer (Chrome / Edge), ixtiyoriy veb-kamera.

```powershell
npm install
npm run dev
```

Brauzerda `http://localhost:5173` manzilini oching (kamera ruxsati `localhost` yoki `HTTPS` muhitida ishlaydi).

### Tekshiruv va ishlab chiqarish yig‘ilishi

```powershell
npm run typecheck
npm run build
npm run preview
```

## Boshqaruv va maxfiylik
- Kamera tasviri **faqat foydalanuvchi brauzerida** qayta ishlanadi, serverga yuborilmaydi va yozib olinmaydi.
- Zaxira boshqaruv:
  - **Chap qo‘l:** `W/A/S/D` (X/Y), `Q/E` (Z), `F` (ushlash)
  - **O‘ng qo‘l:** `Strelkalar` (X/Y), `I/K` (Z), `Enter` (ushlash)
  - **Sichqoncha:** Zaxira rejimida qo‘lni tanlab sudrash, g‘ildirak bilan chuqurlikni o‘zgartirish, `Space` yoki o‘ng tugma bilan ushlash.
