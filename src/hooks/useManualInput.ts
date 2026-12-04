import { useCallback, useEffect, useRef } from 'react';
import type { HandSide } from '../types';

export interface ManualHandInput {
  dx: number;
  dy: number;
  dz: number;
  pinch: boolean;
  pointerDx: number;
  pointerDy: number;
  pointerDz: number;
}

export interface ManualInput {
  Left: ManualHandInput;
  Right: ManualHandInput;
  active: boolean;
}

const emptyInput = (): ManualHandInput => ({
  dx: 0,
  dy: 0,
  dz: 0,
  pinch: false,
  pointerDx: 0,
  pointerDy: 0,
  pointerDz: 0,
});

const LEFT_KEYS: Record<string, 'dx' | 'dy' | 'dz'> = {
  KeyW: 'dy',
  KeyS: 'dy',
  KeyA: 'dx',
  KeyD: 'dx',
  KeyQ: 'dz',
  KeyE: 'dz',
};

const RIGHT_KEYS: Record<string, 'dx' | 'dy' | 'dz'> = {
  ArrowUp: 'dy',
  ArrowDown: 'dy',
  ArrowLeft: 'dx',
  ArrowRight: 'dx',
  KeyI: 'dz',
  KeyK: 'dz',
};

const POSITIVE_Y = new Set(['KeyW', 'ArrowUp']);
const NEGATIVE_X = new Set(['KeyA', 'ArrowLeft']);
const NEGATIVE_Z = new Set(['KeyQ', 'KeyI']);

export function useManualInput(enabled: boolean, mouseHand: HandSide | null = null) {
  const inputRef = useRef<ManualInput>({
    Left: emptyInput(),
    Right: emptyInput(),
    active: false,
  });
  const pressed = useRef(new Set<string>());
  const mousePinchRef = useRef(false);
  const draggingRef = useRef(false);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

  const syncKeys = useCallback(() => {
    const input = inputRef.current;
    const prevLeft = input.Left;
    const prevRight = input.Right;
    input.Left = { ...emptyInput(), pointerDx: prevLeft.pointerDx, pointerDy: prevLeft.pointerDy, pointerDz: prevLeft.pointerDz };
    input.Right = { ...emptyInput(), pointerDx: prevRight.pointerDx, pointerDy: prevRight.pointerDy, pointerDz: prevRight.pointerDz };

    for (const code of pressed.current) {
      const isLeft = code in LEFT_KEYS;
      const isRight = code in RIGHT_KEYS;
      if (isLeft || isRight) {
        const target = isLeft ? input.Left : input.Right;
        const axis = isLeft ? LEFT_KEYS[code] : RIGHT_KEYS[code];
        if (axis === 'dy') target.dy += POSITIVE_Y.has(code) ? 1 : -1;
        else if (axis === 'dx') target.dx += NEGATIVE_X.has(code) ? -1 : 1;
        else target.dz += NEGATIVE_Z.has(code) ? -1 : 1;
      }
      if (code === 'KeyF') input.Left.pinch = true;
      if (code === 'Enter' || code === 'Slash' || code === 'ShiftRight') input.Right.pinch = true;
      if (code === 'Space' && mouseHand) input[mouseHand].pinch = true;
    }
    if (mouseHand && mousePinchRef.current) {
      input[mouseHand].pinch = true;
    }
    input.active = pressed.current.size > 0 || mousePinchRef.current || draggingRef.current;
  }, [mouseHand]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const code = event.code;
      if (
        code in LEFT_KEYS ||
        code in RIGHT_KEYS ||
        code === 'KeyF' ||
        code === 'Enter' ||
        code === 'Slash' ||
        code === 'ShiftRight' ||
        (code === 'Space' && mouseHand)
      ) {
        event.preventDefault();
        pressed.current.add(code);
        syncKeys();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      pressed.current.delete(event.code);
      syncKeys();
    };
    const onBlur = () => {
      pressed.current.clear();
      mousePinchRef.current = false;
      draggingRef.current = false;
      lastPointerRef.current = null;
      syncKeys();
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!mouseHand) return;
      const target = event.target as HTMLElement | null;
      if (target && target.closest('button, input, select, [data-ui-interactive]')) return;
      if (event.button === 0) {
        draggingRef.current = true;
        lastPointerRef.current = { x: event.clientX, y: event.clientY };
      } else if (event.button === 2) {
        mousePinchRef.current = !mousePinchRef.current;
        syncKeys();
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!mouseHand || !draggingRef.current || !lastPointerRef.current) return;
      const dx = (event.clientX - lastPointerRef.current.x) * 0.0085;
      const dy = -(event.clientY - lastPointerRef.current.y) * 0.0085;
      lastPointerRef.current = { x: event.clientX, y: event.clientY };
      inputRef.current[mouseHand].pointerDx += dx;
      inputRef.current[mouseHand].pointerDy += dy;
    };

    const onPointerUp = () => {
      draggingRef.current = false;
      lastPointerRef.current = null;
    };

    const onWheel = (event: WheelEvent) => {
      if (!mouseHand) return;
      const target = event.target as HTMLElement | null;
      if (target && target.closest('[data-ui-interactive]')) return;
      inputRef.current[mouseHand].pointerDz += Math.sign(event.deltaY) * 0.14;
    };

    const onContextMenu = (event: MouseEvent) => {
      if (!mouseHand) return;
      const target = event.target as HTMLElement | null;
      if (target && target.closest('button, input, select, [data-ui-interactive]')) return;
      event.preventDefault();
    };

    if (enabled) {
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
      window.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('wheel', onWheel, { passive: true });
      window.addEventListener('contextmenu', onContextMenu);
    } else {
      onBlur();
    }
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('contextmenu', onContextMenu);
      pressed.current.clear();
    };
  }, [enabled, mouseHand, syncKeys]);

  const toggleMousePinch = useCallback(() => {
    mousePinchRef.current = !mousePinchRef.current;
    syncKeys();
  }, [syncKeys]);

  return { inputRef, toggleMousePinch };
}
