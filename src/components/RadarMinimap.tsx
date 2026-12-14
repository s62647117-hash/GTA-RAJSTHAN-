import React, { useEffect, useRef } from 'react';
import { RadarSnapshot } from '../game/types';

interface RadarMinimapProps {
  radarRef: React.MutableRefObject<RadarSnapshot | null>;
  district: string;
  health: number;
  maxHealth: number;
  stamina: number;
  fuel: number;
  nitro: number;
  inVehicle: boolean;
  isCamel: boolean;
}

export const RadarMinimap: React.FC<RadarMinimapProps> = ({
  radarRef,
  district,
  health,
  maxHealth,
  stamina,
  fuel,
  nitro,
  inVehicle,
  isCamel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const renderRadar = () => {
      const canvas = canvasRef.current;
      const snap = radarRef.current;
      if (canvas && snap) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = 156;
          const h = 104;
          const cx = w / 2;
          const cy = h / 2;
          const scale = 0.62;

          ctx.clearRect(0, 0, w, h);
          ctx.fillStyle = '#15110e';
          ctx.fillRect(0, 0, w, h);

          ctx.save();
          ctx.translate(cx, cy);
          const px = snap.playerX;
          const pz = snap.playerZ;

          // Man Sagar Lake (110, 110)
          ctx.fillStyle = '#0369a1';
          ctx.beginPath();
          ctx.arc((110 - px) * scale, (110 - pz) * scale, 28 * scale, 0, Math.PI * 2);
          ctx.fill();

          // Nahargarh Fort Plateau
          ctx.fillStyle = '#5c4028';
          ctx.fillRect((-142 - px) * scale, (-142 - pz) * scale, 58 * scale, 58 * scale);

          // Badi Chaupar Plaza
          ctx.fillStyle = '#7c3c33';
          ctx.fillRect((-21 - px) * scale, (-21 - pz) * scale, 42 * scale, 42 * scale);

          // Jawahar Circle / Patrika Gate Zone (0, 86)
          ctx.fillStyle = '#8b2f45';
          ctx.fillRect((-25 - px) * scale, (82 - pz) * scale, 50 * scale, 8 * scale);

          // Jaipur Road Grid
          ctx.strokeStyle = '#3f3a36';
          ctx.lineWidth = 7.5;
          for (const c of [-125, -70, 0, 70, 125]) {
            const sx = (c - px) * scale;
            const sz = (c - pz) * scale;
            ctx.beginPath();
            ctx.moveTo(sx, -135 * scale - pz * scale);
            ctx.lineTo(sx, 135 * scale - pz * scale);
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(-135 * scale - px * scale, sz);
            ctx.lineTo(135 * scale - px * scale, sz);
            ctx.stroke();
          }

          // Camera Look FOV Cone
          ctx.save();
          ctx.rotate(-snap.cameraYaw);
          ctx.fillStyle = 'rgba(253, 224, 71, 0.14)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-18, 36);
          ctx.lineTo(18, 36);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          // Radar Blips
          for (const b of snap.blips) {
            const bx = (b.x - px) * scale;
            const bz = (b.z - pz) * scale;
            if (Math.abs(bx) > cx + 8 || Math.abs(bz) > cy + 8) continue;

            if (b.kind === 'checkpoint') {
              ctx.fillStyle = '#facc15';
              ctx.beginPath();
              ctx.arc(bx, bz, 4.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.4;
              ctx.stroke();
            } else if (b.kind === 'taxi') {
              ctx.fillStyle = '#10b981';
              ctx.beginPath();
              ctx.moveTo(bx, bz - 5);
              ctx.lineTo(bx + 5, bz);
              ctx.lineTo(bx, bz + 5);
              ctx.lineTo(bx - 5, bz);
              ctx.closePath();
              ctx.fill();
              ctx.strokeStyle = '#ecfdf5';
              ctx.lineWidth = 1.3;
              ctx.stroke();
            } else if (b.kind === 'patrika') {
              ctx.fillStyle = '#f43f5e';
              ctx.fillRect(bx - 4, bz - 2.5, 8, 5);
            } else if (b.kind === 'fuel') {
              ctx.fillStyle = '#fb923c';
              ctx.fillRect(bx - 3, bz - 3, 6, 6);
            } else if (b.kind === 'mission') {
              ctx.fillStyle = '#f59e0b';
              ctx.fillRect(bx - 3, bz - 3, 6, 6);
            } else if (b.kind === 'police') {
              ctx.fillStyle = Date.now() % 400 < 200 ? '#ef4444' : '#3b82f6';
              ctx.beginPath();
              ctx.arc(bx, bz, 3.6, 0, Math.PI * 2);
              ctx.fill();
            } else if (b.kind === 'spray') {
              ctx.fillStyle = '#22d3ee';
              ctx.fillRect(bx - 3, bz - 3, 6, 6);
            } else if (b.kind === 'collectible') {
              ctx.fillStyle = '#fde047';
              ctx.beginPath();
              ctx.arc(bx, bz, 2.2, 0, Math.PI * 2);
              ctx.fill();
            } else if (b.kind === 'remote') {
              ctx.fillStyle = '#38bdf8';
              ctx.beginPath();
              ctx.arc(bx, bz, 4.4, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.6;
              ctx.stroke();
            } else if (b.kind === 'camel') {
              ctx.fillStyle = '#d97706';
              ctx.beginPath();
              ctx.arc(bx, bz, 2.4, 0, Math.PI * 2);
              ctx.fill();
            } else {
              ctx.fillStyle = '#a8a29e';
              ctx.fillRect(bx - 1.6, bz - 1.6, 3.2, 3.2);
            }
          }

          // Player Marker
          ctx.save();
          ctx.rotate(-snap.playerYaw);
          ctx.fillStyle = '#fef3c7';
          ctx.strokeStyle = '#ea580c';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(0, 6);
          ctx.lineTo(-4.4, -4.4);
          ctx.lineTo(0, -2);
          ctx.lineTo(4.4, -4.4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          ctx.restore();

          // North Tag
          ctx.fillStyle = 'rgba(254, 243, 199, 0.85)';
          ctx.font = 'bold 9px "JetBrains Mono", monospace';
          ctx.fillText('N', cx - 3, 10);
        }
      }
      raf = requestAnimationFrame(renderRadar);
    };
    raf = requestAnimationFrame(renderRadar);
    return () => cancelAnimationFrame(raf);
  }, [radarRef]);

  const hpPct = Math.max(0, Math.min(100, (health / maxHealth) * 100));
  const midPct = Math.max(0, Math.min(100, inVehicle ? nitro : stamina));
  const fuelPct = Math.max(0, Math.min(100, fuel));

  return (
    <div className="pointer-events-none flex flex-col gap-1 w-[132px] sm:w-[158px]">
      <div className="rounded-lg overflow-hidden border-2 border-stone-900/90 ring-1 ring-amber-200/25 bg-[#120e0b] shadow-lg">
        <canvas ref={canvasRef} width={156} height={104} className="block w-full h-[84px] sm:h-[104px]" />
        {/* GTA 5 Style Integrated Health / Stamina-or-NOS / Fuel Bars */}
        <div className="grid grid-cols-3 gap-0.5 p-0.5 bg-stone-950">
          <div className="h-1.5 bg-stone-800 overflow-hidden" title="Health">
            <div
              className={`h-full transition-all duration-150 ${hpPct > 35 ? 'bg-emerald-500' : 'bg-rose-500'}`}
              style={{ width: `${hpPct}%` }}
            />
          </div>
          <div className="h-1.5 bg-stone-800 overflow-hidden" title={inVehicle ? 'Nitrous' : 'Stamina'}>
            <div
              className={`h-full transition-all duration-150 ${inVehicle ? 'bg-sky-400' : 'bg-cyan-400'}`}
              style={{ width: `${midPct}%` }}
            />
          </div>
          <div className="h-1.5 bg-stone-800 overflow-hidden" title="Fuel">
            <div
              className={`h-full transition-all duration-150 ${
                inVehicle && !isCamel ? (fuelPct > 25 ? 'bg-amber-400' : 'bg-rose-500') : 'bg-amber-400/35'
              }`}
              style={{ width: `${inVehicle && !isCamel ? fuelPct : 100}%` }}
            />
          </div>
        </div>
      </div>
      <div className="px-2 py-0.5 rounded bg-[#120e0b]/92 border border-amber-200/15 text-[10px] font-medium text-amber-100/90 truncate">
        {district}
      </div>
    </div>
  );
};
