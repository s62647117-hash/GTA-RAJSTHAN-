import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CarFront,
  Flame,
  Hand,
  Lightbulb,
  Volume2,
  Zap,
} from 'lucide-react';
import { GtaRajasthanEngine } from '../game/engine';
import { WeaponMode } from '../game/types';

interface VirtualControlsProps {
  engine: GtaRajasthanEngine | null;
  inVehicle: boolean;
  isCamel: boolean;
  headlightsOn: boolean;
  weapon: WeaponMode;
  nearbyVehicleName: string | null;
}

export const VirtualControls: React.FC<VirtualControlsProps> = ({
  engine,
  inVehicle,
  isCamel,
  headlightsOn,
  weapon,
  nearbyVehicleName,
}) => {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [sprinting, setSprinting] = useState(false);
  const [boosting, setBoosting] = useState(false);

  const updateStick = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el || !engine) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const ang = Math.atan2(dy, dx);
    const kx = Math.cos(ang) * clamped;
    const ky = Math.sin(ang) * clamped;
    setKnobOffset({ x: kx, y: ky });
    engine.setJoystick(kx / maxR, ky / maxR);
  };

  const resetStick = () => {
    stickPointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    engine?.setJoystick(0, 0);
  };

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-3 sm:inset-x-6 sm:bottom-5 z-20 flex items-end justify-between select-none">
      {/* LEFT THUMB ZONE: Analog Stick (On Foot) or Steer Pedals (Driving) */}
      <div className="pointer-events-auto flex items-end gap-2">
        {!inVehicle ? (
          <div
            ref={stickRef}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (stickPointerId.current !== null) return;
              stickPointerId.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              updateStick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (stickPointerId.current !== e.pointerId) return;
              e.stopPropagation();
              updateStick(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (stickPointerId.current !== e.pointerId) return;
              e.stopPropagation();
              resetStick();
            }}
            onPointerCancel={resetStick}
            style={{ touchAction: 'none' }}
            className="relative w-[112px] h-[112px] sm:w-[126px] sm:h-[126px] rounded-full bg-[#120e0b]/65 border-2 border-amber-200/25 flex items-center justify-center shadow-lg"
            aria-label="Movement thumbstick"
          >
            <div className="w-12 h-12 rounded-full border border-amber-200/15 pointer-events-none" />
            <div
              className="absolute w-12 h-12 rounded-full bg-amber-400/85 border-2 border-amber-100 shadow-md pointer-events-none"
              style={{
                transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
              }}
            />
          </div>
        ) : (
          <div className="flex items-center gap-2.5" style={{ touchAction: 'none' }}>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                engine?.setVirtualKey('KeyA', true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                engine?.setVirtualKey('KeyA', false);
              }}
              onPointerLeave={() => engine?.setVirtualKey('KeyA', false)}
              onPointerCancel={() => engine?.setVirtualKey('KeyA', false)}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-[#120e0b]/82 border border-amber-200/30 active:bg-amber-500 active:text-stone-950 text-amber-100 flex items-center justify-center shadow-lg cursor-pointer"
              aria-label="Steer Left"
            >
              <ArrowLeft className="w-7 h-7" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                engine?.setVirtualKey('KeyD', true);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                engine?.setVirtualKey('KeyD', false);
              }}
              onPointerLeave={() => engine?.setVirtualKey('KeyD', false)}
              onPointerCancel={() => engine?.setVirtualKey('KeyD', false)}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-[#120e0b]/82 border border-amber-200/30 active:bg-amber-500 active:text-stone-950 text-amber-100 flex items-center justify-center shadow-lg cursor-pointer"
              aria-label="Steer Right"
            >
              <ArrowRight className="w-7 h-7" />
            </button>
          </div>
        )}
      </div>

      {/* RIGHT THUMB ZONE: GTA 5 Mobile Action Cluster & Pedals */}
      <div className="pointer-events-auto flex flex-col items-end gap-2" style={{ touchAction: 'none' }}>
        {inVehicle ? (
          <>
            <div className="flex items-center gap-2">
              {!isCamel && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    engine?.toggleHeadlights();
                  }}
                  className={`min-w-[44px] h-11 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 cursor-pointer ${
                    headlightsOn
                      ? 'bg-amber-400 text-stone-950 border-amber-200'
                      : 'bg-[#120e0b]/85 text-stone-200 border-amber-200/25'
                  }`}
                  aria-label="Toggle Headlights"
                >
                  <Lightbulb className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engine?.triggerActionPrimary();
                }}
                className="min-w-[44px] h-11 px-3 rounded-xl bg-[#120e0b]/85 border border-amber-200/25 text-amber-200 active:bg-amber-500 active:text-stone-950 text-xs font-bold flex items-center justify-center cursor-pointer"
                aria-label="Horn"
              >
                <Volume2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engine?.triggerEnterExit();
                }}
                className="min-w-[52px] h-11 px-3 rounded-xl bg-amber-500 text-stone-950 text-xs font-bold flex items-center justify-center gap-1 shadow-lg cursor-pointer"
              >
                <CarFront className="w-4 h-4" />
                Exit
              </button>
            </div>

            <div className="flex items-end gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setBoosting(true);
                  engine?.setVirtualBoost(true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  setBoosting(false);
                  engine?.setVirtualBoost(false);
                }}
                onPointerLeave={() => {
                  setBoosting(false);
                  engine?.setVirtualBoost(false);
                }}
                onPointerCancel={() => {
                  setBoosting(false);
                  engine?.setVirtualBoost(false);
                }}
                className={`w-12 h-12 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center cursor-pointer ${
                  boosting
                    ? 'bg-sky-400 text-stone-950 border-sky-200'
                    : 'bg-[#120e0b]/85 border-sky-400/35 text-sky-300'
                }`}
              >
                <Zap className="w-4 h-4" />
                <span className="text-[9px]">{isCamel ? 'GALLOP' : 'NOS'}</span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engine?.setVirtualKey('Space', true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  engine?.setVirtualKey('Space', false);
                }}
                onPointerLeave={() => engine?.setVirtualKey('Space', false)}
                onPointerCancel={() => engine?.setVirtualKey('Space', false)}
                className="w-12 h-12 rounded-xl bg-[#120e0b]/85 border border-amber-200/25 active:bg-amber-500 active:text-stone-950 text-[11px] font-bold text-stone-200 flex items-center justify-center cursor-pointer"
              >
                {isCamel ? 'JUMP' : 'DRIFT'}
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engine?.setVirtualKey('KeyS', true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  engine?.setVirtualKey('KeyS', false);
                }}
                onPointerLeave={() => engine?.setVirtualKey('KeyS', false)}
                onPointerCancel={() => engine?.setVirtualKey('KeyS', false)}
                className="w-14 h-16 sm:w-16 sm:h-20 rounded-xl bg-rose-950/90 border border-rose-400/40 active:bg-rose-500 text-xs font-bold text-rose-100 flex items-center justify-center shadow-lg cursor-pointer"
              >
                BRAKE
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engine?.setVirtualKey('KeyW', true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  engine?.setVirtualKey('KeyW', false);
                }}
                onPointerLeave={() => engine?.setVirtualKey('KeyW', false)}
                onPointerCancel={() => engine?.setVirtualKey('KeyW', false)}
                className="w-14 h-20 sm:w-16 sm:h-24 rounded-xl bg-emerald-600/95 border border-emerald-300/50 active:bg-emerald-400 text-xs font-bold text-stone-950 flex items-center justify-center shadow-lg cursor-pointer"
              >
                GAS
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2">
              {nearbyVehicleName && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    engine?.triggerEnterExit();
                  }}
                  className="h-11 px-3.5 rounded-xl bg-amber-500 text-stone-950 text-xs font-bold flex items-center gap-1.5 shadow-lg cursor-pointer"
                >
                  <CarFront className="w-4 h-4" />
                  Ride
                </button>
              )}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engine?.setWeapon(weapon === 'patakha' ? 'fists' : 'patakha');
                }}
                className="min-w-[44px] h-11 px-3 rounded-xl bg-[#120e0b]/85 border border-amber-200/25 text-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                aria-label="Switch Weapon"
              >
                {weapon === 'patakha' ? <Flame className="w-4 h-4 text-orange-400" /> : <Hand className="w-4 h-4" />}
              </button>
            </div>

            <div className="flex items-end gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setSprinting(true);
                  engine?.setVirtualSprint(true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  setSprinting(false);
                  engine?.setVirtualSprint(false);
                }}
                onPointerLeave={() => {
                  setSprinting(false);
                  engine?.setVirtualSprint(false);
                }}
                onPointerCancel={() => {
                  setSprinting(false);
                  engine?.setVirtualSprint(false);
                }}
                className={`w-12 h-12 rounded-xl border text-xs font-bold flex flex-col items-center justify-center cursor-pointer ${
                  sprinting
                    ? 'bg-cyan-400 text-stone-950 border-cyan-200'
                    : 'bg-[#120e0b]/85 border-amber-200/25 text-cyan-200'
                }`}
              >
                <Zap className="w-4 h-4" />
                <span className="text-[9px]">RUN</span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engine?.setVirtualKey('Space', true);
                }}
                onPointerUp={(e) => {
                  e.stopPropagation();
                  engine?.setVirtualKey('Space', false);
                }}
                onPointerLeave={() => engine?.setVirtualKey('Space', false)}
                onPointerCancel={() => engine?.setVirtualKey('Space', false)}
                className="w-12 h-12 rounded-xl bg-[#120e0b]/85 border border-amber-200/25 active:bg-amber-500 active:text-stone-950 text-[11px] font-bold text-amber-100 flex items-center justify-center cursor-pointer"
              >
                JUMP
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engine?.triggerActionPrimary();
                }}
                className="w-16 h-16 rounded-full bg-rose-600/95 border-2 border-rose-300/60 active:bg-rose-400 text-xs font-bold text-white flex flex-col items-center justify-center shadow-lg cursor-pointer"
              >
                {weapon === 'patakha' ? <Flame className="w-5 h-5" /> : <Hand className="w-5 h-5" />}
                <span className="text-[10px] mt-0.5">{weapon === 'patakha' ? 'FIRE' : 'HIT'}</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
