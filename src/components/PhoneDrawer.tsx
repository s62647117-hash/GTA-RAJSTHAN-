import React, { useEffect, useState } from 'react';
import {
  Camera,
  CarFront,
  Check,
  Clock,
  Compass,
  Copy,
  Gamepad2,
  ImageDown,
  Lightbulb,
  LogOut,
  MapPin,
  MessageSquare,
  Navigation,
  Paintbrush,
  Radio,
  Send,
  Sliders,
  Sun,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ActiveMissionState,
  CameraMode,
  ChatMessage,
  GameMode,
  MissionDef,
  MultiplayerStatus,
  RadioStation,
  RemotePlayerSummary,
  TimeOfDay,
  VehicleType,
} from '../game/types';
import { LandmarkPoint } from '../game/world';

export type PhoneTab = 'gps' | 'garage' | 'contracts' | 'online' | 'radio' | 'sim';

interface PhoneDrawerProps {
  open: boolean;
  initialTab?: PhoneTab;
  onClose: () => void;
  gameMode: GameMode;
  roomCode: string;
  playerName: string;
  mpStatus: MultiplayerStatus;
  onlinePlayers: RemotePlayerSummary[];
  chatMessages: ChatMessage[];
  inviteCopied: boolean;
  onCopyInvite: () => void;
  onSendChat: (text: string) => void;
  onReturnToMenu: () => void;
  missions: MissionDef[];
  activeMission: ActiveMissionState | null;
  taxiFareActive: boolean;
  inVehicle: boolean;
  landmarks: LandmarkPoint[];
  cameraMode: CameraMode;
  timeOfDay: TimeOfDay;
  autoTimeCycle: boolean;
  clockText: string;
  radioStation: RadioStation;
  headlightsOn: boolean;
  muted: boolean;
  touchMode: boolean;
  onStartMission: (id: string) => void;
  onCancelMission: () => void;
  onTeleport: (id: string) => void;
  onDeliverVehicle: (type: VehicleType) => void;
  onPaintVehicle: (colorHex: number) => void;
  onStartTaxiFare: () => void;
  onCancelTaxiFare: () => void;
  onCapturePhoto: () => void;
  onCameraChange: (mode: CameraMode) => void;
  onTimeChange: (tod: TimeOfDay) => void;
  onToggleAutoTime: () => void;
  onRadioChange: (station: RadioStation) => void;
  onToggleHeadlights: () => void;
  onToggleMute: () => void;
  onToggleTouch: () => void;
}

export const PhoneDrawer: React.FC<PhoneDrawerProps> = ({
  open,
  initialTab = 'gps',
  onClose,
  gameMode,
  roomCode,
  playerName,
  mpStatus,
  onlinePlayers,
  chatMessages,
  inviteCopied,
  onCopyInvite,
  onSendChat,
  onReturnToMenu,
  missions,
  activeMission,
  taxiFareActive,
  inVehicle,
  landmarks,
  cameraMode,
  timeOfDay,
  autoTimeCycle,
  clockText,
  radioStation,
  headlightsOn,
  muted,
  touchMode,
  onStartMission,
  onCancelMission,
  onTeleport,
  onDeliverVehicle,
  onPaintVehicle,
  onStartTaxiFare,
  onCancelTaxiFare,
  onCapturePhoto,
  onCameraChange,
  onTimeChange,
  onToggleAutoTime,
  onRadioChange,
  onToggleHeadlights,
  onToggleMute,
  onToggleTouch,
}) => {
  const [tab, setTab] = useState<PhoneTab>(initialTab);
  const [chatDraft, setChatDraft] = useState('');

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const stations: Array<{ id: RadioStation; label: string; desc: string }> = [
    { id: 'mirchi', label: 'Mirchi Folk FM', desc: 'Rajasthani desert beat & folk pulse' },
    { id: 'jaipur', label: 'Jaipur Bass', desc: 'Heavy Pink City synth cruising' },
    { id: 'thar', label: 'Thar Sunset', desc: 'Warm evening highway synthwave' },
    { id: 'off', label: 'Radio Off', desc: 'Natural Jaipur city & engine acoustics' },
  ];

  const garageRides: Array<{ type: VehicleType; label: string; tag: string }> = [
    { type: 'thar', label: 'Thar Desert 4x4', tag: 'Off-Road SUV' },
    { type: 'bullet', label: 'Royal Bullet 350', tag: 'Classic Cruiser' },
    { type: 'ambassador', label: 'Heritage Ambassador', tag: 'VIP Sedan' },
    { type: 'auto', label: 'Jaipur Auto-Rickshaw', tag: 'City Tuk-Tuk' },
    { type: 'camel', label: 'Marwari Camel Mount', tag: 'Desert Ride' },
  ];

  const paintSwatches: Array<{ name: string; hex: number; css: string }> = [
    { name: 'Jaipur Pink', hex: 0xe11d48, css: '#e11d48' },
    { name: 'Royal Gold', hex: 0xf59e0b, css: '#f59e0b' },
    { name: 'Thar Olive', hex: 0x3b4d38, css: '#3b4d38' },
    { name: 'Obsidian', hex: 0x18181b, css: '#18181b' },
    { name: 'Saffron', hex: 0xea580c, css: '#ea580c' },
    { name: 'Jal Emerald', hex: 0x059669, css: '#059669' },
  ];

  const colorToCss = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatDraft.trim();
    if (!clean) return;
    onSendChat(clean);
    setChatDraft('');
  };

  const mpStatusText =
    mpStatus === 'connected'
      ? 'Live Connected'
      : mpStatus === 'connecting'
        ? 'Connecting...'
        : mpStatus === 'offline'
          ? 'Server Unavailable (Static Host)'
          : 'Disconnected';

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center sm:justify-end bg-black/55 p-0 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full sm:w-[404px] max-h-[86vh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[#16110e] border-t-2 sm:border-2 border-amber-200/25 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Phone Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-amber-200/15 bg-[#110d0a]">
          <div>
            <div className="text-[11px] font-mono-tabular text-amber-400">
              {gameMode === 'multi' ? `ROOM ${roomCode}` : 'SINGLE PLAYER'} · {clockText}
            </div>
            <h2 className="font-display text-2xl font-bold text-amber-50 leading-none mt-0.5">
              Rathore Phone
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onCapturePhoto}
              className="min-w-[44px] h-11 px-2.5 rounded-xl bg-[#241c17] hover:bg-[#31261f] border border-amber-200/20 text-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
              title="Save Jaipur Snapshot"
            >
              <ImageDown className="w-4 h-4" />
              <span className="hidden xs:inline">Photo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onReturnToMenu();
              }}
              className="min-w-[44px] h-11 px-2.5 rounded-xl bg-[#241c17] hover:bg-[#31261f] border border-amber-200/20 text-stone-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
              title="Switch Mode / Main Menu"
            >
              <LogOut className="w-4 h-4" />
              <span>Modes</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-11 h-11 rounded-xl bg-stone-800/80 hover:bg-stone-700 text-stone-200 flex items-center justify-center cursor-pointer"
              aria-label="Close phone"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Phone Tab Strip */}
        <div className="grid grid-cols-6 gap-1 p-1.5 bg-[#110d0a] border-b border-amber-200/10">
          {[
            { id: 'gps' as const, label: 'GPS', icon: MapPin },
            { id: 'garage' as const, label: 'Cars', icon: CarFront },
            { id: 'contracts' as const, label: 'Jobs', icon: Compass },
            { id: 'online' as const, label: 'Squad', icon: Users },
            { id: 'radio' as const, label: 'Radio', icon: Radio },
            { id: 'sim' as const, label: 'Sim', icon: Sliders },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[44px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                  active ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:bg-stone-800/70'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Phone Body */}
        <div className="p-4 overflow-y-auto space-y-2.5">
          {tab === 'gps' && (
            <>
              <div className="text-xs text-stone-400 mb-1">
                Tap any Jaipur landmark to travel there right away:
              </div>
              {landmarks.map((lm) => (
                <button
                  key={lm.id}
                  type="button"
                  onClick={() => {
                    onTeleport(lm.id);
                    onClose();
                  }}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-xl bg-[#201915] hover:bg-[#2a201b] border border-amber-200/15 flex items-center justify-between text-left cursor-pointer"
                >
                  <div>
                    <div className="text-sm font-semibold text-amber-100">{lm.name}</div>
                    <div className="text-[11px] font-mono-tabular text-stone-400">
                      X {lm.x} · Z {lm.z}
                    </div>
                  </div>
                  <span className="text-xs font-bold text-amber-400 shrink-0 ml-2">GO</span>
                </button>
              ))}
            </>
          )}

          {tab === 'garage' && (
            <div className="space-y-3.5">
              {/* Taxi / Auto Fare Dispatch */}
              <div className="p-3 rounded-xl bg-[#201915] border border-emerald-400/25">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                      <Navigation className="w-3.5 h-3.5" />
                      Jaipur Passenger Fare
                    </div>
                    <div className="text-[11px] text-stone-400 mt-0.5">
                      Pick up &amp; drop passengers across Jaipur (+₹200 cab bonus in Auto/Ambassador)
                    </div>
                  </div>
                  {taxiFareActive ? (
                    <button
                      type="button"
                      onClick={onCancelTaxiFare}
                      className="min-h-[40px] px-3 rounded-lg bg-rose-600 text-white text-xs font-bold shrink-0 cursor-pointer"
                    >
                      Cancel
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onStartTaxiFare();
                        onClose();
                      }}
                      className="min-h-[40px] px-3.5 rounded-lg bg-emerald-500 text-stone-950 text-xs font-bold shrink-0 cursor-pointer"
                    >
                      Dispatch
                    </button>
                  )}
                </div>
              </div>

              {/* Instant Vehicle Delivery */}
              <div>
                <div className="text-xs font-semibold text-stone-300 mb-1.5">
                  Deliver Ride Ahead of You
                </div>
                <div className="space-y-1.5">
                  {garageRides.map((ride) => (
                    <button
                      key={ride.type}
                      type="button"
                      onClick={() => {
                        onDeliverVehicle(ride.type);
                        onClose();
                      }}
                      className="w-full min-h-[46px] px-3.5 py-2 rounded-xl bg-[#201915] hover:bg-[#2a201b] border border-amber-200/15 flex items-center justify-between text-left cursor-pointer"
                    >
                      <div>
                        <div className="text-sm font-semibold text-amber-100">{ride.label}</div>
                        <div className="text-[11px] text-stone-400">{ride.tag}</div>
                      </div>
                      <span className="text-xs font-bold text-amber-400">CALL</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Paint Respray */}
              <div>
                <div className="text-xs font-semibold text-stone-300 mb-1.5 flex items-center gap-1.5">
                  <Paintbrush className="w-3.5 h-3.5 text-amber-400" />
                  Custom Respray {inVehicle ? '(Active Vehicle)' : '(Enter a vehicle first)'}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {paintSwatches.map((sw) => (
                    <button
                      key={sw.name}
                      type="button"
                      onClick={() => onPaintVehicle(sw.hex)}
                      className="min-h-[44px] px-2 rounded-xl bg-[#201915] hover:bg-[#2a201b] border border-amber-200/15 flex items-center gap-2 text-[11px] font-medium text-stone-200 cursor-pointer"
                    >
                      <span
                        className="w-4 h-4 rounded-md border border-white/25 shrink-0"
                        style={{ backgroundColor: sw.css }}
                      />
                      <span className="truncate">{sw.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'contracts' && (
            <>
              {activeMission && (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-amber-300">Active: {activeMission.def.title}</div>
                    <div className="text-[11px] text-stone-300">
                      {Math.ceil(activeMission.timeRemaining)}s remaining
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onCancelMission}
                    className="px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Abort
                  </button>
                </div>
              )}
              {missions.map((m) => (
                <div
                  key={m.id}
                  className="p-3.5 rounded-xl bg-[#201915] border border-amber-200/15 flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-amber-100">{m.title}</div>
                      <div className="text-[11px] text-stone-400">{m.district}</div>
                    </div>
                    <span className="font-mono-tabular text-sm font-bold text-emerald-400 shrink-0">
                      +₹{m.reward.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <p className="text-xs text-stone-300 leading-relaxed">{m.description}</p>
                  <button
                    type="button"
                    onClick={() => {
                      onStartMission(m.id);
                      onClose();
                    }}
                    className="min-h-[44px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-bold cursor-pointer"
                  >
                    Start Contract
                  </button>
                </div>
              ))}
            </>
          )}

          {tab === 'online' && (
            <div className="space-y-3.5">
              {gameMode === 'single' ? (
                <div className="p-4 rounded-xl bg-[#201915] border border-amber-200/20 space-y-3">
                  <div className="text-sm font-bold text-amber-100">Open World Single Player Active</div>
                  <p className="text-xs text-stone-300 leading-relaxed">
                    You are currently exploring Jaipur solo. Switch to the Main Menu and choose Online Multiplayer to create or join a shared room with your brother.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onReturnToMenu();
                    }}
                    className="min-h-[44px] w-full rounded-xl bg-sky-500 hover:bg-sky-400 text-stone-950 text-xs font-bold cursor-pointer"
                  >
                    Open Mode Select Menu
                  </button>
                </div>
              ) : (
                <>
                  {/* Room Summary & Invite Link */}
                  <div className="p-3.5 rounded-xl bg-[#201915] border border-sky-400/25 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] text-stone-400">Room Code</div>
                        <div className="font-mono-tabular text-lg font-bold text-sky-300">{roomCode}</div>
                      </div>
                      <button
                        type="button"
                        onClick={onCopyInvite}
                        className="min-h-[44px] px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-stone-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {inviteCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        <span>{inviteCopied ? 'Copied!' : 'Copy Invite'}</span>
                      </button>
                    </div>
                    <div className="text-[11px] text-stone-300 flex items-center justify-between">
                      <span>Status: {mpStatusText}</span>
                      <span className="font-mono-tabular text-amber-300">
                        {onlinePlayers.length + 1} in Jaipur
                      </span>
                    </div>
                  </div>

                  {/* Players in Room */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-stone-300">Drivers in This Room</div>
                    <div className="px-3 py-2 rounded-xl bg-[#201915] border border-amber-200/15 flex items-center justify-between">
                      <div className="text-xs font-bold text-amber-200">{playerName} (You)</div>
                      <span className="text-[11px] text-emerald-400 font-semibold">Host / Active</span>
                    </div>
                    {onlinePlayers.length === 0 ? (
                      <div className="px-3 py-3 rounded-xl bg-[#1a1410] border border-stone-800 text-xs text-stone-400">
                        Waiting for another player. Share your Room Code <span className="font-mono-tabular text-sky-300 font-bold">{roomCode}</span> or tap Copy Invite.
                      </div>
                    ) : (
                      onlinePlayers.map((p) => (
                        <div
                          key={p.id}
                          className="px-3 py-2 rounded-xl bg-[#201915] border border-sky-400/20 flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="w-3 h-3 rounded-full shrink-0 border border-white/30"
                              style={{ backgroundColor: colorToCss(p.color) }}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-stone-100 truncate">{p.name}</div>
                              <div className="text-[10px] text-stone-400 truncate">{p.district}</div>
                            </div>
                          </div>
                          <span className="text-[10px] font-mono-tabular text-sky-300 uppercase shrink-0">
                            {p.inVehicle && p.vehicleType ? p.vehicleType : 'On Foot'}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Live Room Chat */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-stone-300 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-sky-400" />
                      Live Room Chat
                    </div>
                    <div className="h-36 overflow-y-auto rounded-xl bg-[#110d0a] border border-amber-200/15 p-2.5 space-y-1.5">
                      {chatMessages.length === 0 ? (
                        <div className="text-xs text-stone-500 text-center py-8">
                          No messages yet. Say Padharo Sa!
                        </div>
                      ) : (
                        chatMessages.map((msg) => (
                          <div key={msg.id} className="text-xs leading-snug">
                            <span
                              className="font-bold mr-1.5"
                              style={{ color: colorToCss(msg.color) }}
                            >
                              {msg.name}:
                            </span>
                            <span className="text-stone-200 break-words">{msg.text}</span>
                          </div>
                        ))
                      )}
                    </div>
                    <form onSubmit={handleChatSubmit} className="flex gap-1.5">
                      <input
                        type="text"
                        value={chatDraft}
                        onChange={(e) => setChatDraft(e.target.value)}
                        maxLength={140}
                        placeholder="Message your squad..."
                        className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#201915] border border-amber-200/20 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-sky-400"
                      />
                      <button
                        type="submit"
                        className="min-w-[44px] h-11 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-stone-950 font-bold flex items-center justify-center cursor-pointer"
                        aria-label="Send message"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'radio' && (
            <div className="space-y-2">
              {stations.map((st) => {
                const active = radioStation === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onRadioChange(st.id)}
                    className={`w-full min-h-[52px] px-4 py-2.5 rounded-xl border text-left flex items-center justify-between cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-stone-950 border-amber-300'
                        : 'bg-[#201915] text-stone-200 border-amber-200/15 hover:bg-[#2a201b]'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold">{st.label}</div>
                      <div className={`text-xs ${active ? 'text-stone-900' : 'text-stone-400'}`}>{st.desc}</div>
                    </div>
                    <Radio className="w-4 h-4 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'sim' && (
            <div className="space-y-3.5">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-300 mb-1.5">
                  <Camera className="w-3.5 h-3.5 text-amber-400" />
                  Camera View (Drag screen to look 360°)
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['chase', 'cockpit', 'cinematic'] as CameraMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onCameraChange(mode)}
                      className={`min-h-[44px] rounded-xl text-xs font-bold capitalize cursor-pointer ${
                        cameraMode === mode
                          ? 'bg-amber-500 text-stone-950'
                          : 'bg-[#201915] text-stone-200 border border-amber-200/15'
                      }`}
                    >
                      {mode === 'cockpit' ? '1st Person' : mode}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-stone-300 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    Jaipur Clock ({clockText})
                  </span>
                  <button
                    type="button"
                    onClick={onToggleAutoTime}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                      autoTimeCycle ? 'bg-emerald-500 text-stone-950' : 'bg-stone-800 text-stone-300'
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    {autoTimeCycle ? 'Live Cycle ON' : 'Paused'}
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['golden', 'noon', 'night'] as TimeOfDay[]).map((tod) => (
                    <button
                      key={tod}
                      type="button"
                      onClick={() => onTimeChange(tod)}
                      className={`min-h-[44px] rounded-xl text-xs font-bold capitalize cursor-pointer ${
                        timeOfDay === tod
                          ? 'bg-amber-500 text-stone-950'
                          : 'bg-[#201915] text-stone-200 border border-amber-200/15'
                      }`}
                    >
                      {tod}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={onToggleHeadlights}
                  className={`min-h-[48px] rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-1 cursor-pointer ${
                    headlightsOn
                      ? 'bg-amber-400 text-stone-950'
                      : 'bg-[#201915] text-stone-200 border border-amber-200/15'
                  }`}
                >
                  <Lightbulb className="w-4 h-4" />
                  <span>Lights</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleTouch}
                  className={`min-h-[48px] rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-1 cursor-pointer ${
                    touchMode
                      ? 'bg-amber-400 text-stone-950'
                      : 'bg-[#201915] text-stone-200 border border-amber-200/15'
                  }`}
                >
                  <Gamepad2 className="w-4 h-4" />
                  <span>Touch Pad</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="min-h-[48px] rounded-xl bg-[#201915] border border-amber-200/15 text-stone-200 text-xs font-bold flex flex-col items-center justify-center gap-1 cursor-pointer"
                >
                  {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-amber-300" />}
                  <span>{muted ? 'Muted' : 'Audio'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
