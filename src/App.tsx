import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Coffee,
  Copy,
  Fuel,
  ShieldAlert,
  Smartphone,
  Star,
  User,
  Users,
} from 'lucide-react';
import { PhoneDrawer, PhoneTab } from './components/PhoneDrawer';
import { RadarMinimap } from './components/RadarMinimap';
import { VirtualControls } from './components/VirtualControls';
import { GtaRajasthanEngine } from './game/engine';
import {
  CameraMode,
  HudSnapshot,
  MissionDef,
  RadarSnapshot,
  RadioStation,
  TimeOfDay,
} from './game/types';
import { LandmarkPoint } from './game/world';

const PLAYER_NAME_STORAGE_KEY = 'gta_rajasthan_name_v1';

const INITIAL_HUD: HudSnapshot = {
  started: false,
  gameMode: 'single',
  roomCode: 'JAIPUR-1',
  playerName: 'Veer',
  mpStatus: 'disconnected',
  onlinePlayers: [],
  chatMessages: [],
  paused: false,
  cash: 1800,
  health: 100,
  maxHealth: 100,
  stamina: 100,
  fuel: 100,
  wantedLevel: 0,
  wantedCooldown: 0,
  inVehicle: false,
  vehicleType: null,
  vehicleName: null,
  speedKmh: 0,
  rpm: 0,
  gear: 'N',
  nitro: 100,
  headlightsOn: false,
  weapon: 'patakha',
  district: 'Patrika Gate · Jawahar Circle, Jaipur',
  nearbyVehicleName: null,
  nearbyMission: null,
  nearbyChaiStall: false,
  nearbyFuelPump: false,
  activeMission: null,
  taxiFare: null,
  missionBanner: null,
  timeOfDay: 'golden',
  autoTimeCycle: true,
  clockText: '17:30',
  cameraMode: 'chase',
  radioStation: 'off',
  collectiblesFound: 0,
  totalCollectibles: 10,
  missionsCompleted: 0,
  wasted: false,
};

function sanitizeRoomInput(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16);
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GtaRajasthanEngine | null>(null);
  const radarRef = useRef<RadarSnapshot | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [missions, setMissions] = useState<MissionDef[]>([]);
  const [landmarks, setLandmarks] = useState<LandmarkPoint[]>([]);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [phoneTab, setPhoneTab] = useState<PhoneTab>('gps');
  const [muted, setMuted] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [touchMode, setTouchMode] = useState(false);

  const [playerNameInput, setPlayerNameInput] = useState<string>(() => {
    try {
      return localStorage.getItem(PLAYER_NAME_STORAGE_KEY) || 'Veer';
    } catch {
      return 'Veer';
    }
  });
  const [roomInput, setRoomInput] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    const paramRoom = params.get('room');
    if (paramRoom) {
      const cleaned = sanitizeRoomInput(paramRoom);
      if (cleaned) return cleaned;
    }
    return 'JAIPUR-1';
  });
  const [inviteCopied, setInviteCopied] = useState(false);

  useEffect(() => {
    const updateTouchDefault = () => {
      const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
      if (hasTouch || window.innerWidth < 920) {
        setTouchMode(true);
      }
    };
    updateTouchDefault();
  }, []);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new GtaRajasthanEngine(
      mount,
      (snapshot) => {
        setHud(snapshot);
        if (engineRef.current) {
          radarRef.current = engineRef.current.radarSnapshot;
        }
      },
      (lost) => setContextLost(lost)
    );
    engineRef.current = engine;
    radarRef.current = engine.radarSnapshot;
    setMissions(engine.getMissions());
    setLandmarks(engine.getLandmarks());

    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        if (e.code === 'Escape') {
          target.blur();
          setPhoneOpen(false);
        }
        return;
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        setPhoneTab('gps');
        setPhoneOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleToggleMute = () => {
    const next = !muted;
    setMuted(next);
    engineRef.current?.audio.setMuted(next);
  };

  const handleTimeChange = (tod: TimeOfDay) => {
    engineRef.current?.applyTimeOfDay(tod);
  };

  const handleCameraChange = (mode: CameraMode) => {
    engineRef.current?.setCameraMode(mode);
  };

  const handleRadioChange = (station: RadioStation) => {
    engineRef.current?.setRadioStation(station);
  };

  const handleCopyInvite = async (codeOverride?: string) => {
    const code = sanitizeRoomInput(codeOverride ?? roomInput) || 'JAIPUR-1';
    const url = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 2200);
    } catch {
      setInviteCopied(false);
    }
  };

  const handleStartMultiplayer = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = playerNameInput.trim().slice(0, 18) || 'Rathore';
    const cleanRoom = sanitizeRoomInput(roomInput) || 'JAIPUR-1';
    setPlayerNameInput(cleanName);
    setRoomInput(cleanRoom);
    try {
      localStorage.setItem(PLAYER_NAME_STORAGE_KEY, cleanName);
    } catch {
      // Ignore private browsing quota errors
    }
    engineRef.current?.startMultiplayer(cleanName, cleanRoom);
  };

  const openPhoneOnTab = (tab: PhoneTab) => {
    setPhoneTab(tab);
    setPhoneOpen(true);
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#130f0c] select-none">
      {/* Full-Viewport 3D WebGL Mount (touch-action: none for 360 look-around) */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        style={{ touchAction: 'none' }}
      />

      {/* WebGL Context Lost Fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#130f0c]/95 p-6 text-center">
          <div className="max-w-md rounded-2xl border border-amber-200/20 bg-[#1b1410] p-6">
            <h2 className="font-display text-2xl font-bold text-amber-200">Graphics Context Paused</h2>
            <p className="mt-2 text-sm text-stone-300">
              WebGL context was interrupted. Reload the page to restore Jaipur 3D rendering.
            </p>
          </div>
        </div>
      )}

      {/* Two-Section Title / Mode Launch Screen over Live Patrika Gate Orbit */}
      {!hud.started && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-gradient-to-t from-[#0d0907]/92 via-[#150e0a]/65 to-[#0d0907]/78 p-3 sm:p-6 overflow-y-auto">
          <div className="w-full max-w-4xl rounded-2xl bg-[#140f0c]/95 border border-amber-300/25 p-4 sm:p-7 shadow-2xl my-auto">
            <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
              <div>
                <div className="text-xs font-medium tracking-wide text-amber-300/90">
                  Patrika Gate · Hawa Mahal · Nahargarh Fort · Jal Mahal
                </div>
                <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-amber-50 mt-0.5 leading-none">
                  GTA RAJASTHAN
                </h1>
              </div>

              <div className="grid grid-cols-3 gap-3 py-2 px-3 rounded-xl bg-[#1d1612] border border-amber-200/10 shrink-0">
                <div>
                  <div className="text-[10px] text-stone-400">Cash</div>
                  <div className="font-mono-tabular text-sm sm:text-base font-bold text-emerald-400">
                    ₹{hud.cash.toLocaleString('en-IN')}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-stone-400">Jobs</div>
                  <div className="font-mono-tabular text-sm sm:text-base font-bold text-amber-200">
                    {hud.missionsCompleted}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-stone-400">Rupees</div>
                  <div className="font-mono-tabular text-sm sm:text-base font-bold text-amber-400">
                    {hud.collectiblesFound}/{hud.totalCollectibles}
                  </div>
                </div>
              </div>
            </div>

            {/* TWO SECTIONS: Open World Single Player & Online Multiplayer */}
            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* SECTION 1: OPEN WORLD SINGLE PLAYER */}
              <div className="rounded-xl bg-[#1c1511] border border-amber-300/25 p-4 sm:p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-wider">
                    <User className="w-4 h-4" />
                    <span>Section 1 · Solo Free-Roam</span>
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-amber-50 mt-1">
                    Open World Single Player
                  </h2>
                  <p className="mt-1.5 text-xs sm:text-sm text-stone-300 leading-relaxed">
                    Explore Jaipur at your own pace. Cruise in 1st-person cockpit or chase view, run Taxi &amp; Auto fares, hit speed traps, sip Kulhad Chai, and evade Jaipur Police.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-stone-300 bg-[#140f0c] p-2.5 rounded-lg border border-amber-200/10">
                    <div>
                      <span className="text-amber-300 font-semibold">Drag Screen:</span> 360° Look
                    </div>
                    <div>
                      <span className="text-amber-300 font-semibold">Stick / WASD:</span> Drive &amp; Walk
                    </div>
                    <div>
                      <span className="text-amber-300 font-semibold">C / Cam:</span> 1st-Person Cockpit
                    </div>
                    <div>
                      <span className="text-amber-300 font-semibold">P / Phone:</span> GPS &amp; Garage
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.startSinglePlayer()}
                    className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display text-2xl font-bold tracking-wide transition-colors cursor-pointer"
                  >
                    Play Single Player
                  </button>
                </div>
              </div>

              {/* SECTION 2: ONLINE MULTIPLAYER */}
              <form
                onSubmit={handleStartMultiplayer}
                className="rounded-xl bg-[#141a20] border border-sky-400/30 p-4 sm:p-5 flex flex-col justify-between gap-3.5"
              >
                <div>
                  <div className="flex items-center gap-2 text-sky-300 text-xs font-bold uppercase tracking-wider">
                    <Users className="w-4 h-4" />
                    <span>Section 2 · Co-Op Free-Roam</span>
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-amber-50 mt-1">
                    Multiplayer Room
                  </h2>
                  <p className="mt-1 text-xs text-stone-300 leading-relaxed">
                    Play live in Jaipur with your brother or friends. Share the same Room Code to see each other&apos;s rides, nametags, horns, fireworks, and room chat.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="block">
                      <span className="text-[11px] font-semibold text-stone-300">Driver Name</span>
                      <input
                        type="text"
                        value={playerNameInput}
                        onChange={(e) => setPlayerNameInput(e.target.value)}
                        maxLength={18}
                        placeholder="Your Name"
                        className="mt-1 w-full min-h-[44px] px-3 rounded-xl bg-[#0e1216] border border-sky-400/25 text-sm text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-sky-400"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] font-semibold text-stone-300">Room Code</span>
                      <input
                        type="text"
                        value={roomInput}
                        onChange={(e) => setRoomInput(sanitizeRoomInput(e.target.value))}
                        maxLength={16}
                        placeholder="JAIPUR-1"
                        className="mt-1 w-full min-h-[44px] px-3 rounded-xl bg-[#0e1216] border border-sky-400/25 font-mono-tabular text-sm font-bold text-sky-200 placeholder:text-stone-500 focus:outline-none focus:border-sky-400"
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyInvite()}
                      className="min-h-[48px] px-3.5 rounded-xl bg-[#1f2830] hover:bg-[#293540] border border-sky-400/25 text-sky-200 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      {inviteCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      <span>{inviteCopied ? 'Copied' : 'Invite'}</span>
                    </button>
                    <button
                      type="submit"
                      className="flex-1 min-h-[48px] px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-stone-950 font-display text-2xl font-bold tracking-wide transition-colors cursor-pointer"
                    >
                      Join Room
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Active Gameplay HUD (GTA 5 Mobile + Simulator Layout) */}
      {hud.started && (
        <>
          {/* TOP-LEFT: GTA 5 Rectangular Radar + Integrated Health/Stamina/Fuel + Context Buttons */}
          <div className="pointer-events-none fixed top-3 left-3 sm:top-4 sm:left-4 z-20 flex flex-col gap-1.5 max-w-[180px] sm:max-w-[210px]">
            <RadarMinimap
              radarRef={radarRef}
              district={hud.district}
              health={hud.health}
              maxHealth={hud.maxHealth}
              stamina={hud.stamina}
              fuel={hud.fuel}
              nitro={hud.nitro}
              inVehicle={hud.inVehicle}
              isCamel={hud.vehicleType === 'camel'}
            />

            {hud.nearbyVehicleName && !hud.inVehicle && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => engineRef.current?.triggerEnterExit()}
                className="pointer-events-auto min-h-[44px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold shadow cursor-pointer text-left truncate"
              >
                Ride {hud.nearbyVehicleName}
              </button>
            )}

            {hud.nearbyChaiStall && !hud.inVehicle && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => engineRef.current?.drinkChai()}
                className="pointer-events-auto min-h-[44px] px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 text-xs font-bold shadow flex items-center gap-1.5 cursor-pointer"
              >
                <Coffee className="w-4 h-4 shrink-0" />
                <span>Chai (₹20)</span>
              </button>
            )}

            {hud.nearbyFuelPump && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => engineRef.current?.refuelNow()}
                className="pointer-events-auto min-h-[44px] px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-stone-950 text-xs font-bold shadow flex items-center gap-1.5 cursor-pointer"
              >
                <Fuel className="w-4 h-4 shrink-0" />
                <span>Refuel (₹100)</span>
              </button>
            )}

            {hud.nearbyMission && !hud.activeMission && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => engineRef.current?.startMissionById(hud.nearbyMission!.id)}
                className="pointer-events-auto min-h-[44px] px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-bold shadow cursor-pointer text-left truncate"
              >
                Start: {hud.nearbyMission.title}
              </button>
            )}
          </div>

          {/* TOP-RIGHT: GTA 5 Cash, Stars, Clock, Quick Cam/Squad/Phone, & Vehicle Simulator Telemetry */}
          <div className="pointer-events-none fixed top-3 right-3 sm:top-4 sm:right-4 z-20 flex flex-col items-end gap-1.5">
            <div className="flex items-center gap-1.5">
              {/* Quick Camera Mode Button */}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => engineRef.current?.cycleCameraMode()}
                className="pointer-events-auto min-w-[44px] h-11 px-2.5 rounded-xl bg-[#120e0b]/90 border border-amber-200/20 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                title="Switch Camera (Chase / 1st-Person / Cinematic)"
              >
                <Camera className="w-4 h-4" />
                <span className="hidden sm:inline capitalize">
                  {hud.cameraMode === 'cockpit' ? '1st' : hud.cameraMode}
                </span>
              </button>

              {/* Quick Squad / Chat Button in Multiplayer */}
              {hud.gameMode === 'multi' && (
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => openPhoneOnTab('online')}
                  className="pointer-events-auto min-w-[44px] h-11 px-2.5 rounded-xl bg-[#131d26]/92 border border-sky-400/35 text-sky-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  title="Squad & Room Chat"
                >
                  <Users className="w-4 h-4" />
                  <span className="font-mono-tabular">{hud.onlinePlayers.length + 1}</span>
                </button>
              )}

              {/* Jaipur Smartphone Button */}
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => openPhoneOnTab('gps')}
                className="pointer-events-auto min-w-[44px] h-11 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
                aria-label="Open Jaipur Phone"
              >
                <Smartphone className="w-4 h-4" />
                <span>Phone</span>
              </button>
            </div>

            {/* Cash + Wanted Stars + Jaipur Time + Multiplayer Room Indicator */}
            <div className="px-3 py-2 rounded-xl bg-[#120e0b]/90 border border-amber-200/20 flex flex-col items-end gap-1 min-w-[148px]">
              <div className="flex items-center justify-between w-full gap-2">
                <span className="font-mono-tabular text-[11px] text-stone-400">{hud.clockText}</span>
                <span className="font-mono-tabular text-base sm:text-lg font-bold text-emerald-400 leading-none">
                  ₹{hud.cash.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex items-center justify-between w-full gap-2">
                <div className="flex items-center gap-0.5" aria-label={`Wanted level ${hud.wantedLevel} of 5`}>
                  {[1, 2, 3, 4, 5].map((starIdx) => (
                    <Star
                      key={starIdx}
                      className={`w-3.5 h-3.5 ${
                        starIdx <= hud.wantedLevel ? 'fill-amber-400 text-amber-400' : 'text-stone-700'
                      }`}
                    />
                  ))}
                </div>
                {hud.wantedLevel > 0 ? (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-400">
                    <ShieldAlert className="w-3 h-3" />
                    POLICE
                  </span>
                ) : hud.gameMode === 'multi' ? (
                  <span className="font-mono-tabular text-[10px] font-bold text-sky-300">
                    {hud.roomCode} · {hud.mpStatus === 'offline' ? 'OFFLINE' : `${hud.onlinePlayers.length + 1} LIVE`}
                  </span>
                ) : null}
              </div>
            </div>

            {/* Simulator Gearbox, Speed & RPM Cluster when in Vehicle */}
            {hud.inVehicle && (
              <div className="px-3 py-2 rounded-xl bg-[#120e0b]/90 border border-amber-200/20 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-amber-500 text-stone-950 font-mono-tabular text-lg font-extrabold flex items-center justify-center">
                  {hud.gear}
                </div>
                <div className="text-right">
                  <div className="font-mono-tabular text-xl sm:text-2xl font-bold text-amber-100 leading-none">
                    {hud.speedKmh}
                    <span className="text-[10px] font-normal text-stone-400 ml-1">KM/H</span>
                  </div>
                  <div className="font-mono-tabular text-[10px] text-amber-400/90 mt-0.5">
                    {hud.vehicleType === 'camel' ? 'CAMEL GAIT' : `${hud.rpm} RPM`}
                  </div>
                </div>
              </div>
            )}

            {/* Active Mission Objective */}
            {hud.activeMission && (
              <div className="pointer-events-auto px-3 py-2 rounded-xl bg-[#1b140e]/94 border border-amber-400/35 max-w-[205px] text-right">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-amber-300 truncate">{hud.activeMission.def.title}</span>
                  <span className="font-mono-tabular font-bold text-rose-300 shrink-0">
                    {Math.ceil(hud.activeMission.timeRemaining)}s
                  </span>
                </div>
                <div className="text-[11px] text-stone-200 mt-0.5 truncate">
                  {hud.activeMission.def.type === 'bounty'
                    ? `Crates: ${hud.activeMission.progress}/${hud.activeMission.totalTargets}`
                    : hud.activeMission.def.checkpoints[hud.activeMission.checkpointIndex]?.label ?? ''}
                </div>
              </div>
            )}

            {/* Active Jaipur Taxi / Auto Fare Card */}
            {hud.taxiFare && (
              <div className="pointer-events-auto px-3 py-2 rounded-xl bg-[#0e1b14]/94 border border-emerald-400/40 max-w-[205px] text-right">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-emerald-300 truncate">
                    {hud.taxiFare.stage === 'pickup' ? 'Pickup' : 'Dropoff'}: {hud.taxiFare.passengerName}
                  </span>
                  <span className="font-mono-tabular font-bold text-amber-300 shrink-0">
                    {hud.taxiFare.distMeters}m
                  </span>
                </div>
                <div className="text-[11px] text-stone-200 mt-0.5 truncate">
                  {hud.taxiFare.targetLabel} · ₹{hud.taxiFare.reward}
                </div>
              </div>
            )}
          </div>

          {/* Center Event Banner */}
          {hud.missionBanner && (
            <div className="pointer-events-none fixed top-28 sm:top-6 left-1/2 -translate-x-1/2 z-20 px-4 py-2 rounded-xl bg-[#120e0b]/94 border border-amber-300/30 text-center shadow-xl max-w-[88vw]">
              <div
                className={`font-display text-xl sm:text-2xl font-bold tracking-wide leading-tight ${
                  hud.missionBanner.tone === 'emerald'
                    ? 'text-emerald-400'
                    : hud.missionBanner.tone === 'crimson'
                      ? 'text-rose-400'
                      : 'text-amber-300'
                }`}
              >
                {hud.missionBanner.title}
              </div>
              <div className="text-xs text-stone-200 mt-0.5">{hud.missionBanner.subtitle}</div>
            </div>
          )}

          {/* Wasted Overlay */}
          {hud.wasted && (
            <div className="pointer-events-none fixed inset-0 z-30 flex items-center justify-center bg-rose-950/55">
              <div className="px-8 py-5 rounded-2xl bg-[#120e0b]/95 border border-rose-500/40 text-center">
                <div className="font-display text-5xl sm:text-6xl font-bold tracking-wider text-rose-500">
                  BUSTED / WASTED
                </div>
                <div className="text-sm text-stone-300 mt-1">Recovering at SMS Hospital Jaipur...</div>
              </div>
            </div>
          )}

          {/* GTA 5 Mobile Multi-Touch Virtual Controls */}
          {touchMode && (
            <VirtualControls
              engine={engineRef.current}
              inVehicle={hud.inVehicle}
              isCamel={hud.vehicleType === 'camel'}
              headlightsOn={hud.headlightsOn}
              weapon={hud.weapon}
              nearbyVehicleName={hud.nearbyVehicleName}
            />
          )}

          {/* Jaipur Smartphone Drawer (GPS, Garage, Contracts, Squad & Chat, Radio, Sim) */}
          <PhoneDrawer
            open={phoneOpen}
            initialTab={phoneTab}
            onClose={() => setPhoneOpen(false)}
            gameMode={hud.gameMode}
            roomCode={hud.roomCode}
            playerName={hud.playerName}
            mpStatus={hud.mpStatus}
            onlinePlayers={hud.onlinePlayers}
            chatMessages={hud.chatMessages}
            inviteCopied={inviteCopied}
            onCopyInvite={() => handleCopyInvite(hud.roomCode)}
            onSendChat={(text) => engineRef.current?.sendChatMessage(text)}
            onReturnToMenu={() => engineRef.current?.returnToMenu()}
            missions={missions}
            activeMission={hud.activeMission}
            taxiFareActive={Boolean(hud.taxiFare)}
            inVehicle={hud.inVehicle}
            landmarks={landmarks}
            cameraMode={hud.cameraMode}
            timeOfDay={hud.timeOfDay}
            autoTimeCycle={hud.autoTimeCycle}
            clockText={hud.clockText}
            radioStation={hud.radioStation}
            headlightsOn={hud.headlightsOn}
            muted={muted}
            touchMode={touchMode}
            onStartMission={(id) => engineRef.current?.startMissionById(id)}
            onCancelMission={() => engineRef.current?.cancelMission()}
            onTeleport={(id) => engineRef.current?.teleportToLandmark(id)}
            onDeliverVehicle={(type) => engineRef.current?.deliverVehicle(type)}
            onPaintVehicle={(hex) => engineRef.current?.paintActiveVehicle(hex)}
            onStartTaxiFare={() => engineRef.current?.startTaxiFare()}
            onCancelTaxiFare={() => engineRef.current?.cancelTaxiFare()}
            onCapturePhoto={() => engineRef.current?.capturePhoto()}
            onCameraChange={handleCameraChange}
            onTimeChange={handleTimeChange}
            onToggleAutoTime={() => engineRef.current?.toggleAutoTimeCycle()}
            onRadioChange={handleRadioChange}
            onToggleHeadlights={() => engineRef.current?.toggleHeadlights()}
            onToggleMute={handleToggleMute}
            onToggleTouch={() => setTouchMode((v) => !v)}
          />
        </>
      )}
    </div>
  );
}
