import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import { motion } from 'framer-motion';
import { Camera, Check, Hand, Loader2, ScanFace, ShieldAlert, Sliders, X } from 'lucide-react';
import type { CalibrationMap, CameraStatus, HandSide, TrackingFrame } from '../../types';
import { palmCenter, palmSize } from '../../utils/math';
import { CameraPreview } from './CameraPreview';

export const DEFAULT_CALIBRATION: CalibrationMap = {
  Left: { centerX: 0.32, centerY: 0.52, palmSize: 0.16 },
  Right: { centerX: 0.68, centerY: 0.52, palmSize: 0.16 },
};

interface Props {
  status: CameraStatus;
  videoRef: MutableRefObject<HTMLVideoElement | null>;
  frameRef: MutableRefObject<TrackingFrame | null>;
  mirrored: boolean;
  sensitivity: number;
  onChangeSensitivity: (value: number) => void;
  onChangeMirrored: (value: boolean) => void;
  onStartCamera: () => void;
  onStopCamera: () => void;
  onFinish: (calibration: CalibrationMap) => void;
  onClose: () => void;
}

export function CalibrationModal({
  status,
  videoRef,
  frameRef,
  mirrored,
  sensitivity,
  onChangeSensitivity,
  onChangeMirrored,
  onStartCamera,
  onStopCamera,
  onFinish,
  onClose,
}: Props) {
  const [step, setStep] = useState(0);
  const [holdProgress, setHoldProgress] = useState(0);
  const [captureProgress, setCaptureProgress] = useState(0);
  const [captured, setCaptured] = useState<CalibrationMap | null>(null);
  const [twoHands, setTwoHands] = useState(false);
  const [progress, setProgress] = useState(0);
  const [success, setSuccess] = useState(false);
  const holdRef = useRef(0);
  const captureRef = useRef(0);
  const samplesRef = useRef<CalibrationMap[]>([]);
  const finishedRef = useRef(false);
  const successTimerRef = useRef<number | null>(null);
  // Keep the freshest callback without restarting the 100 ms sampling timer.
  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  const readTwoHands = useCallback(() => {
    const frame = frameRef.current;
    if (!frame || performance.now() - frame.receivedAt > 350) return null;
    if (frame.hands.length < 2) return null;
    const left = frame.hands.find((h) => h.side === 'Left');
    const right = frame.hands.find((h) => h.side === 'Right');
    if (!left || !right) return null;
    const result = {} as CalibrationMap;
    for (const [side, detection] of [['Left', left], ['Right', right]] as Array<[HandSide, typeof left]>) {
      const center = palmCenter(detection.landmarks);
      result[side] = {
        centerX: center.x,
        centerY: center.y,
        palmSize: palmSize(detection.landmarks),
      };
    }
    return result;
  }, [frameRef]);

  useEffect(() => {
    if (status.state === 'ready' && step === 0) {
      setStep(1);
    } else if (status.state !== 'ready' && step > 0) {
      setStep(0);
    }
  }, [status.state, step]);

  useEffect(() => () => {
    if (successTimerRef.current !== null) window.clearTimeout(successTimerRef.current);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const reading = readTwoHands();
      setTwoHands(!!reading);
      const frame = frameRef.current;
      const left = frame?.hands.find((hand) => hand.side === 'Left');
      const right = frame?.hands.find((hand) => hand.side === 'Right');
      const fresh = !!frame && performance.now() - frame.receivedAt < 350;

      if (step === 1) {
        if (fresh && left && !right) {
          setProgress(20);
          holdRef.current = Math.max(0, holdRef.current - 0.08);
        } else if (fresh && left && right) {
          holdRef.current = Math.min(1, holdRef.current + 0.08);
          setProgress(40 + holdRef.current * 20);
        } else {
          holdRef.current = Math.max(0, holdRef.current - 0.12);
          setProgress(Math.round(holdRef.current > 0 ? 20 + holdRef.current * 20 : 0));
        }
        setHoldProgress(holdRef.current);
        if (holdRef.current >= 1) setStep(2);
      }

      if (step === 2 && reading) {
        samplesRef.current.push(reading);
        if (samplesRef.current.length > 24) samplesRef.current.shift();
        captureRef.current = Math.min(1, captureRef.current + 0.055);
        setCaptureProgress(captureRef.current);
        setProgress(Math.round(80 + captureRef.current * 20));

        if (captureRef.current >= 0.55 && !captured) {
          const avg = {} as CalibrationMap;
          for (const side of ['Left', 'Right'] as const) {
            const count = samplesRef.current.length;
            avg[side] = {
              centerX: samplesRef.current.reduce((s, r) => s + r[side].centerX, 0) / count,
              centerY: samplesRef.current.reduce((s, r) => s + r[side].centerY, 0) / count,
              palmSize: samplesRef.current.reduce((s, r) => s + r[side].palmSize, 0) / count,
            };
          }
          setCaptured(avg);
        }
        if (captureRef.current >= 1 && !finishedRef.current) {
          finishedRef.current = true;
          setProgress(100);
          setSuccess(true);
          const finalCalibration = captured ?? samplesRef.current[samplesRef.current.length - 1] ?? DEFAULT_CALIBRATION;
          successTimerRef.current = window.setTimeout(() => onFinishRef.current(finalCalibration), 700);
        }
      } else if (step === 2) {
        captureRef.current = Math.max(0, captureRef.current - 0.08);
        setCaptureProgress(captureRef.current);
        setProgress(Math.round(80 + captureRef.current * 20));
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [step, readTwoHands, captured, frameRef]);

  const recalibrate = () => {
    samplesRef.current = [];
    captureRef.current = 0;
    holdRef.current = 0;
    finishedRef.current = false;
    setProgress(60);
    setSuccess(false);
    setCaptureProgress(0);
    setCaptured(null);
  };

  const finish = () => {
    onFinish(captured ?? DEFAULT_CALIBRATION);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020610]/85 p-4 backdrop-blur-md"
      data-ui-interactive
    >
      <motion.div
        initial={{ scale: 0.96, y: 16 }}
        animate={{ scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-white/10 bg-gradient-to-br from-[#0d1c36]/95 to-[#06101f]/95 shadow-glass"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-sky-400/15 text-sky-300">
              <ScanFace size={22} />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">Kamera va qo‘llarni kalibrlash</h2>
              <p className="text-xs text-slate-400">Ikkala qo‘lingiz simulyatorga aniq uzatilishi uchun sozlash oynasi</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white" aria-label="Yopish">
            <X size={20} />
          </button>
        </div>

        <div className="grid gap-6 p-6 md:grid-cols-[1.15fr_1fr]">
          <div>
            <CameraPreview videoRef={videoRef} frameRef={frameRef} status={status} mirrored={mirrored} showGuideZones />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
              <label className="flex cursor-pointer items-center gap-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={mirrored}
                  onChange={(e) => onChangeMirrored(e.target.checked)}
                  className="rounded border-white/20 bg-ink-900 accent-sky-400"
                />
                Ko‘zgudagi kabi ko‘rsatish (tavsiya etiladi)
              </label>
              {status.state === 'ready' && (
                <button onClick={onStopCamera} className="rounded-lg border border-rose-400/30 bg-rose-500/15 px-2.5 py-1 text-[11px] font-medium text-rose-200 hover:bg-rose-500/25">
                  Kamerani o‘chirish
                </button>
              )}
            </div>

            <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-slate-300"><Sliders size={13} className="text-sky-400" /> Harakat sezuvchanligi</span>
                <span className="font-mono text-sky-300">{sensitivity.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={1.8}
                step={0.05}
                value={sensitivity}
                onChange={(e) => onChangeSensitivity(Number(e.target.value))}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/10 accent-sky-400"
              />
            </div>

            <p className="mt-2.5 text-center text-[11px] text-slate-500">
              Tasvir faqat brauzeringizda lokal qayta ishlanadi · serverga yuborilmaydi va yozib olinmaydi
            </p>
          </div>

          <div className="flex flex-col">
            <div className="mb-3">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-slate-300">{success ? 'Kalibrlash muvaffaqiyatli yakunlandi' : 'Haqiqiy kuzatuv barqarorligi'}</span>
                <span className="font-mono text-sky-300">{Math.round(progress)}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  className={success ? 'h-full rounded-full bg-emerald-400' : 'h-full rounded-full bg-gradient-to-r from-sky-500 via-violet-400 to-emerald-400'}
                  animate={{ width: `${progress}%` }}
                  transition={{ duration: 0.18 }}
                />
              </div>
            </div>
            <div className="mb-5 flex items-center gap-2">
              {['Ruxsat', 'Qo‘llar', 'Holat'].map((label, index) => (
                <div key={label} className="flex flex-1 items-center gap-2">
                  <div
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-semibold ${
                      step > index
                        ? 'border-emerald-400/50 bg-emerald-400/20 text-emerald-300'
                        : step === index
                          ? 'border-sky-400/60 bg-sky-400/20 text-sky-200'
                          : 'border-white/10 bg-white/5 text-slate-500'
                    }`}
                  >
                    {step > index ? <Check size={14} /> : index + 1}
                  </div>
                  <span className={`text-[11px] ${step === index ? 'text-white' : 'text-slate-500'}`}>{label}</span>
                </div>
              ))}
            </div>

            {step === 0 && (
              <div className="flex flex-1 flex-col justify-center space-y-4">
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm leading-relaxed text-slate-300">
                  Kameraga ruxsat bering va noutbuk kamerasi qarshisida <strong className="text-white">ikkala qo‘lingizni</strong> ko‘rsating. Yaxshi yoritilgan joyda qo‘llaringiz kafti kameraga qarab tursin.
                </div>
                {status.state !== 'ready' ? (
                  <button
                    onClick={onStartCamera}
                    disabled={status.state === 'requesting'}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-4 py-3 font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110 disabled:opacity-60"
                  >
                    {status.state === 'requesting' ? <Loader2 className="animate-spin" size={18} /> : <Camera size={18} />}
                    {status.state === 'requesting' ? 'Kamera ishga tushmoqda…' : 'Kamerani yoqish'}
                  </button>
                ) : (
                  <button
                    onClick={() => setStep(1)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-4 py-3 font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110"
                  >
                    <Check size={18} /> Kamera tayyor, davom etish
                  </button>
                )}

                {(status.state === 'denied' || status.state === 'error') && (
                  <div className="space-y-2 rounded-xl border border-rose-400/25 bg-rose-500/10 p-3 text-xs text-rose-200">
                    <p className="flex items-center gap-1.5 font-semibold"><ShieldAlert size={14} /> {status.message}</p>
                    <ol className="list-decimal space-y-1 pl-4 text-[11px] text-rose-100/85">
                      <li>Brauzer manzil satri chap/o‘ng tomonidagi kamera yoki qulf belgisini bosing.</li>
                      <li><strong>Kamera (Camera)</strong> ruxsatini <strong>Ruxsat berish (Allow)</strong> holatiga o‘tkazing.</li>
                      <li>Windows 11 da: <em>Sozlamalar → Maxfiylik va xavfsizlik → Kamera</em> yoqilganini tekshiring.</li>
                    </ol>
                  </div>
                )}
              </div>
            )}

            {step === 1 && (
              <div className="flex flex-1 flex-col justify-center space-y-4">
                <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <Hand className="mt-0.5 shrink-0 text-sky-300" size={20} />
                  <p className="text-sm leading-relaxed text-slate-300">
                    Chap qo‘lingizni ko‘k ramkaga, o‘ng qo‘lingizni binafsha ramkaga qo‘yib 1 soniya ushlab turing.
                  </p>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400"
                    animate={{ width: `${holdProgress * 100}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{twoHands ? 'Ikkala qo‘l aniqlandi ✓' : 'Ikkala qo‘l kutilmoqda…'}</span>
                  <span>{Math.round(holdProgress * 100)}%</span>
                </div>
                <button
                  onClick={() => setStep(2)}
                  disabled={holdProgress < 1}
                  className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-cyan-400 px-4 py-3 font-semibold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Barqarorlikni tekshirish
                </button>
              </div>
            )}

            {step === 2 && (
              <div className="flex flex-1 flex-col justify-center space-y-4">
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm leading-relaxed text-slate-300">
                  Qo‘llaringizni o‘zingizga qulay boshlang‘ich holatda tuting. Tizim bir nechta kadrdan o‘rtacha markaz va o‘lchamni yozib oladi.
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-violet-400 to-emerald-400"
                    animate={{ width: `${captureProgress * 100}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{captured ? 'Boshlang‘ich holat saqlandi ✓' : captureProgress > 0 ? 'Holat yozib olinmoqda…' : 'Ikkala qo‘lni kadrda tuting'}</span>
                  {captured && (
                    <button onClick={recalibrate} className="text-sky-300 hover:underline">Qayta o‘lchash</button>
                  )}
                </div>
                <div className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-center text-xs font-semibold text-emerald-200">
                  {success ? 'Kalibrlash tugallandi — operatsiya xonasiga o‘tish…' : 'Qo‘llar barqaror kadrlar yozilmoqda… 100% da avtomatik o‘tish'}
                </div>
              </div>
            )}

            <button onClick={finish} className="mt-4 text-center text-xs text-slate-500 underline-offset-4 hover:text-slate-300 hover:underline">
              Standart sozlamalar bilan boshlash
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
