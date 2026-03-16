"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import {
  Activity, Map as MapIcon, Monitor, BrainCircuit, BellRing,
  ShieldAlert, Settings, Users, TrendingUp, AlertTriangle, Zap,
  ArrowUpRight, ArrowDownRight, Minus, Clock
} from "lucide-react";
import BlueprintCanvas from "@/components/BlueprintCanvas";
import DigitalSignboard from "@/components/DigitalSignboard";
import { Zone, AIPrediction, AIRecommendation, SignboardData } from "@/lib/types";
import {
  generatePredictions,
  generateRecommendations,
  recordDensitySnapshot,
  estimateWaitTime
} from "@/lib/crowdAI";

interface AlertLog {
  id: string;
  time: string;
  message: string;
  type: 'info' | 'warning' | 'danger';
}

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'route' | 'signboard'>('dashboard');
  const [zones, setZones] = useState<Zone[]>([]);
  const [predictions, setPredictions] = useState<AIPrediction[]>([]);
  const [recommendations, setRecommendations] = useState<AIRecommendation[]>([]);
  const [selectedRecommendation, setSelectedRecommendation] = useState<AIRecommendation | null>(null);
  const [history, setHistory] = useState<{ time: string, count: number }[]>([]);
  const [haltedZoneIds, setHaltedZoneIds] = useState<Set<string>>(new Set());
  const [alerts, setAlerts] = useState<AlertLog[]>([
    { id: 'init', time: new Date().toLocaleTimeString('en-US', { hour12: false }), message: 'System initialized. AI monitoring active.', type: 'info' }
  ]);
  const prevDangerZonesRef = useRef<Set<string>>(new Set());

  // Density change handler
  const handleDensityChange = (zoneId: string, newCount: number) => {
    setZones(prev => prev.map(zone => {
      if (zone.id !== zoneId) return zone;
      const ratio = newCount / zone.capacity;
      let status: Zone['status'] = 'safe';
      if (ratio >= 0.8) status = 'danger';
      else if (ratio >= 0.5) status = 'warning';
      return { ...zone, currentCount: newCount, status };
    }));
  };

  // Record density snapshots and run AI engine
  useEffect(() => {
    if (zones.length === 0) return;
    recordDensitySnapshot(zones);
    setPredictions(generatePredictions(zones));
    setRecommendations(generateRecommendations(zones, 900, 600));
    
    // Update history for graph (max 30 points)
    const now = new Date().toLocaleTimeString('en-US', { hour12: false, minute: '2-digit', second: '2-digit' });
    const totalCount = zones.reduce((s, z) => s + z.currentCount, 0);
    setHistory(prev => [...prev.slice(-29), { time: now, count: totalCount }]);
  }, [zones]);

  // Trigger alerts on new danger zones
  useEffect(() => {
    const currentDanger = new Set(zones.filter(z => z.status === 'danger').map(z => z.id));
    currentDanger.forEach(zoneId => {
      if (!prevDangerZonesRef.current.has(zoneId)) {
        const name = zones.find(z => z.id === zoneId)?.name;
        setAlerts(prev => [{
          id: `alert-${Date.now()}-${zoneId}`,
          time: new Date().toLocaleTimeString('en-US', { hour12: false }),
          message: `CRITICAL: Overcrowding at ${name}. AI rerouting protocols active.`,
          type: 'danger'
        }, ...prev]);
      }
    });
    prevDangerZonesRef.current = currentDanger;
  }, [zones]);

  // Computed stats
  const totalPeople = zones.reduce((s, z) => s + z.currentCount, 0);
  const totalCapacity = zones.reduce((s, z) => s + z.capacity, 0);
  const avgDensity = totalCapacity > 0 ? Math.round((totalPeople / totalCapacity) * 100) : 0;
  const dangerCount = zones.filter(z => z.status === 'danger').length;
  const safeCount = zones.filter(z => z.status === 'safe').length;
  const hasActiveDanger = dangerCount > 0;

  // Signboard data
  const signboardData: SignboardData[] = useMemo(() => zones.map(z => ({
    zoneName: z.name,
    welcomeMessage: z.status === 'danger'
      ? 'Please follow alternate routes.'
      : z.status === 'warning'
      ? 'Moderate crowd. Expect short delays.'
      : 'Welcome! Enjoy your visit.',
    waitTimeMinutes: estimateWaitTime(z),
    crowdLevel: z.status,
    currentCount: z.currentCount,
    capacity: z.capacity,
  })), [zones]);

  return (
    <div className="flex h-screen w-full overflow-hidden">
      {/* Sidebar */}
      <aside className="w-20 lg:w-64 glass flex flex-col items-center justify-between py-6 border-r border-border/50 z-20">
        <div className="flex flex-col items-center w-full gap-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-accent flex items-center justify-center shadow-[0_0_20px_rgba(0,112,243,0.4)]">
              <BrainCircuit className="text-white w-6 h-6" />
            </div>
            <span className="text-xl font-bold tracking-tight hidden lg:block bg-clip-text text-transparent bg-gradient-to-r from-white to-white/70">
              CrowdWise
            </span>
          </div>
          <nav className="flex flex-col gap-4 w-full px-4">
            <NavButton icon={<Activity />} label="Dashboard" active={activeTab === 'dashboard'} onClick={() => setActiveTab('dashboard')} />
            <NavButton icon={<MapIcon />} label="SmartRoute" active={activeTab === 'route'} onClick={() => setActiveTab('route')} />
            <NavButton icon={<Monitor />} label="Digital Signboard" active={activeTab === 'signboard'} onClick={() => setActiveTab('signboard')} />
          </nav>
        </div>
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 rounded-full bg-surface-hover border border-border flex items-center justify-center overflow-hidden">
            <img src="https://api.dicebear.com/7.x/avataaars/svg?seed=Operator" alt="User" />
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col relative overflow-hidden">
        {/* Header */}
        <header className="h-20 glass flex items-center justify-between px-8 border-b border-border/50 z-10 relative overflow-hidden shrink-0">
          {hasActiveDanger && <div className="absolute inset-0 bg-danger/10 animate-pulse-slow pointer-events-none" />}
          <div className="relative z-10">
            <h1 className="text-2xl font-semibold tracking-tight">
              {activeTab === 'dashboard' ? 'Live Dashboard' : activeTab === 'route' ? 'SmartRoute AI Overlay' : 'Digital Signboard'}
            </h1>
            <p className={`text-sm flex items-center gap-2 mt-1 ${hasActiveDanger ? 'text-danger font-medium' : 'text-foreground/60'}`}>
              <span className={`w-2 h-2 rounded-full animate-pulse-slow ${hasActiveDanger ? 'bg-danger' : 'bg-success'}`} />
              {hasActiveDanger ? 'CRITICAL: AI REDIRECT PROTOCOL ACTIVE' : 'AI Monitoring Active'}
            </p>
          </div>

          {/* Header stat pills */}
          <div className="flex gap-3 relative z-10">
            <HeaderPill label="Zones" value={zones.length} color="text-accent" />
            <HeaderPill label="Capacity" value={totalCapacity || '---'} />
          </div>
        </header>

        {/* Tab Content */}
        {activeTab === 'dashboard' && (
          <div className="flex-1 flex flex-col overflow-hidden p-6 gap-6 overflow-y-auto custom-scrollbar">
            {/* Stat Cards Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 shrink-0">
              <StatCard icon={<Users className="w-6 h-6" />} label="Total People" value={totalPeople} color="text-primary" glow="shadow-[0_0_20px_rgba(0,112,243,0.15)]" />
              <StatCard icon={<TrendingUp className="w-6 h-6" />} label="Avg Density" value={`${avgDensity}%`} color={avgDensity > 80 ? 'text-danger' : avgDensity > 50 ? 'text-warning' : 'text-success'} glow={avgDensity > 80 ? 'shadow-[0_0_20px_rgba(255,69,58,0.15)]' : ''} />
              <StatCard icon={<AlertTriangle className="w-6 h-6" />} label="Danger Zones" value={dangerCount} color="text-danger" glow={dangerCount > 0 ? 'shadow-[0_0_20px_rgba(255,69,58,0.2)]' : ''} />
              <StatCard icon={<ShieldAlert className="w-6 h-6" />} label="Safe Zones" value={safeCount} color="text-success" glow="" />
            </div>

            {/* Main workspace */}
            <div className="flex-1 flex flex-col lg:flex-row gap-6 min-h-[500px]">
              {/* Left Column: Visualizations & Simulation */}
              <div className="flex-[2] flex flex-col gap-6">
                {/* Visualizations Row */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 h-[280px]">
                  {/* Live Trend Graph */}
                  <div className="glass-card p-5 flex flex-col">
                    <h3 className="text-sm font-semibold border-b border-border pb-3 mb-4 flex items-center gap-2 text-foreground/70 uppercase tracking-widest">
                      <TrendingUp className="w-4 h-4 text-primary" /> Live Crowd Trend
                    </h3>
                    <div className="flex-1 flex items-end gap-1 px-2">
                       {history.length === 0 ? (
                         <div className="w-full h-full flex items-center justify-center text-foreground/20 text-[10px]">Awaiting telemetry...</div>
                       ) : (
                         history.map((h, i) => {
                           const max = Math.max(...history.map(d => d.count), 1);
                           const height = (h.count / max) * 100;
                           return (
                             <div 
                               key={i} 
                               className="flex-1 bg-primary/40 hover:bg-primary/70 transition-all rounded-t-sm relative group"
                               style={{ height: `${Math.max(5, height)}%` }}
                             >
                               <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-surface border border-border px-2 py-1 rounded text-[10px] opacity-0 group-hover:opacity-100 transition-opacity z-20 pointer-events-none whitespace-nowrap">
                                  {h.count} people @ {h.time}
                               </div>
                             </div>
                           );
                         })
                       )}
                    </div>
                  </div>

                  {/* 2D Heatmap Grid */}
                  <div className="glass-card p-5 flex flex-col">
                    <h3 className="text-sm font-semibold border-b border-border pb-3 mb-4 flex items-center gap-2 text-foreground/70 uppercase tracking-widest">
                      <Zap className="w-4 h-4 text-accent" /> Spatial Heatmap
                    </h3>
                    <div className="flex-1 grid grid-cols-3 grid-rows-3 gap-2 p-1">
                       {zones.length === 0 ? (
                         <div className="col-span-3 row-span-3 flex items-center justify-center text-foreground/20 text-[10px]">No zone data</div>
                       ) : (
                         [...Array(9)].map((_, i) => {
                           const zone = zones[i];
                           if (!zone) return <div key={i} className="bg-surface/10 rounded-lg border border-white/5" />;
                           return (
                             <div 
                               key={i} 
                               className={`rounded-lg border transition-all flex flex-col items-center justify-center p-1 text-center group cursor-help ${
                                 zone.status === 'danger' ? 'bg-danger/20 border-danger/40 ring-1 ring-danger/30' :
                                 zone.status === 'warning' ? 'bg-warning/20 border-warning/40' :
                                 'bg-success/20 border-success/40'
                               }`}
                             >
                                <span className="text-[8px] font-bold text-foreground/80 truncate w-full px-1">{zone.name}</span>
                                <span className={`text-[10px] font-mono font-bold ${
                                  zone.status === 'danger' ? 'text-danger' :
                                  zone.status === 'warning' ? 'text-warning' : 'text-success'
                                }`}>{Math.round((zone.currentCount/zone.capacity)*100)}%</span>
                                
                                <div className="absolute scale-0 group-hover:scale-100 transition-transform bg-black/90 border border-white/10 p-2 rounded-lg text-[10px] z-50 pointer-events-none shadow-2xl">
                                   {zone.name}: {zone.currentCount}/{zone.capacity}
                                </div>
                             </div>
                           );
                         })
                       )}
                    </div>
                  </div>
                </div>

                {/* Event Log */}
                <div className={`glass-card p-6 flex-1 flex flex-col relative overflow-hidden transition-colors duration-500 ${hasActiveDanger ? 'border-danger/50 shadow-[0_0_30px_rgba(255,69,58,0.2)]' : ''}`}>
                  <h3 className="text-sm font-semibold border-b border-border pb-4 mb-4 flex items-center gap-3 text-foreground/70 uppercase tracking-widest">
                    {hasActiveDanger ? <BellRing className="w-4 h-4 text-danger animate-pulse" /> : <ShieldAlert className="w-4 h-4 text-foreground/50" />}
                    Live Event Log
                  </h3>
                  <div className="flex-1 overflow-y-auto space-y-3 pr-2 z-10 custom-scrollbar">
                    {alerts.map(alert => (
                      <div key={alert.id} className={`p-3 rounded-xl border text-xs ${
                        alert.type === 'danger' ? 'bg-danger/10 border-danger/50' :
                        alert.type === 'warning' ? 'bg-warning/10 border-warning/50' :
                        'bg-surface border-border/50'
                      }`}>
                        <div className="flex justify-between items-start">
                          <p className={alert.type === 'danger' ? 'text-danger font-medium' : alert.type === 'info' ? 'text-success' : ''}>{alert.message}</p>
                          <p className="text-foreground/40 text-[9px] font-mono ml-4">{alert.time}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column: Simulation & Data Breakdown */}
              <div className="flex-[1] flex flex-col gap-6 min-w-[380px]">
                {/* Simulation Controls (REINSTATED) */}
                <div className="glass-card p-6 flex flex-col h-[60%]">
                  <h3 className="text-sm font-semibold border-b border-border pb-4 mb-5 flex items-center gap-3 text-foreground/70 uppercase tracking-widest">
                    <Settings className="w-4 h-4 text-primary" /> Live Simulation
                  </h3>
                  <div className="flex-1 flex flex-col gap-4 overflow-y-auto pr-2 custom-scrollbar">
                    {zones.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-foreground/40 text-center text-sm gap-2 opacity-50">
                        <Monitor className="w-8 h-8" />
                        <p>No active zones for simulation.</p>
                      </div>
                    ) : zones.map(zone => (
                      <div key={zone.id} className="p-3 bg-surface/30 rounded-xl border border-border/30">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-xs font-semibold text-foreground/80">{zone.name}</span>
                          <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold ${
                            zone.status === 'safe' ? 'bg-success/20 text-success' :
                            zone.status === 'warning' ? 'bg-warning/20 text-warning' : 'bg-danger/20 text-danger'
                          }`}>{zone.status.toUpperCase()}</span>
                        </div>
                        <input
                          type="range" min="0" max={Math.max(zone.capacity * 1.5, 100)}
                          value={zone.currentCount}
                          onChange={(e) => handleDensityChange(zone.id, parseInt(e.target.value))}
                          className="w-full h-1.5 bg-surface rounded-lg cursor-pointer accent-primary mb-2"
                        />
                        <div className="flex justify-between text-[10px] text-foreground/40 font-mono">
                          <span>{zone.currentCount} people</span>
                          <span>Cap: {zone.capacity}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Mini Zone Breakdown */}
                <div className="glass-card p-6 flex-1 flex flex-col overflow-hidden">
                  <h3 className="text-sm font-semibold border-b border-border pb-4 mb-5 flex items-center gap-3 text-foreground/70 uppercase tracking-widest">
                    <Activity className="w-4 h-4 text-accent" /> Zone Health
                  </h3>
                  <div className="flex-1 flex flex-col gap-3 overflow-y-auto pr-2 custom-scrollbar">
                    {zones.map(zone => {
                      const fill = Math.min(100, (zone.currentCount / zone.capacity) * 100);
                      return (
                        <div key={zone.id} className="flex flex-col gap-1.5">
                          <div className="flex justify-between items-end text-[10px]">
                            <span className="text-foreground/60">{zone.name}</span>
                            <span className="font-bold">{Math.round(fill)}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-surface rounded-full overflow-hidden">
                             <div 
                               className={`h-full transition-all duration-500 rounded-full ${
                                 zone.status === 'danger' ? 'bg-danger shadow-[0_0_8px_rgba(255,69,58,0.5)]' :
                                 zone.status === 'warning' ? 'bg-warning' : 'bg-success'
                               }`}
                               style={{ width: `${fill}%` }}
                             />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'route' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 px-6 py-5 flex gap-6 overflow-hidden">
              {/* Canvas with AI routes */}
              <div className="flex-[3] glass-card flex flex-col relative overflow-hidden border-0 shadow-2xl">
                <BlueprintCanvas zones={zones} onZonesChange={setZones} showRoutes={true} recommendations={recommendations} />
              </div>

              {/* AI Predictions Panel */}
              <div className="flex-[1] flex flex-col gap-5 min-w-[300px] overflow-hidden">
                {/* AI Predictions */}
                <div className="glass-card p-5 flex-1 flex flex-col overflow-hidden">
                  <h3 className="font-semibold text-sm border-b border-border pb-3 mb-4 flex items-center gap-2 uppercase tracking-wider text-foreground/70">
                    <Zap className="w-4 h-4 text-accent" /> AI Predictions
                  </h3>
                  <div className="flex-1 overflow-y-auto space-y-3 pr-1 custom-scrollbar">
                    {predictions.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-foreground/40 text-center text-xs px-4">
                        Draw zones and adjust density to see AI predictions.
                      </div>
                    ) : predictions.map(pred => (
                      <div key={pred.zoneId} className="p-3 bg-surface/50 rounded-lg border border-border/50">
                        <div className="flex justify-between items-center mb-2">
                          <span className="font-medium text-accent text-xs">{pred.zoneName}</span>
                          <div className="flex items-center gap-1 text-[10px]">
                            {pred.trend === 'rising' && <ArrowUpRight className="w-3 h-3 text-danger" />}
                            {pred.trend === 'falling' && <ArrowDownRight className="w-3 h-3 text-success" />}
                            {pred.trend === 'stable' && <Minus className="w-3 h-3 text-foreground/40" />}
                            <span className={
                              pred.trend === 'rising' ? 'text-danger' :
                              pred.trend === 'falling' ? 'text-success' : 'text-foreground/40'
                            }>{pred.trend}</span>
                          </div>
                        </div>
                        <div className="w-full h-2 bg-surface rounded-full overflow-hidden mb-2">
                          <div className="h-full rounded-full transition-all duration-500" style={{
                            width: `${Math.min(100, pred.currentFillPercent)}%`,
                            background: pred.currentFillPercent >= 80 ? '#ff453a' : pred.currentFillPercent >= 50 ? '#ffd60a' : '#32d74b',
                          }} />
                        </div>
                        <div className="flex justify-between text-[10px] text-foreground/50">
                          <span>Fill: {pred.currentFillPercent}%</span>
                          {pred.predictedTimeToDanger && (
                            <span className="text-danger flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              Danger in ~{pred.predictedTimeToDanger}m
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* AI Recommendations */}
                <div className="glass-card p-5 h-[45%] flex flex-col overflow-hidden">
                  <h3 className="font-semibold text-sm border-b border-border pb-3 mb-3 flex items-center gap-2 uppercase tracking-wider text-foreground/70">
                    <BrainCircuit className="w-4 h-4 text-primary" /> AI Recommendations
                  </h3>
                  <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                    {recommendations.length === 0 ? (
                      <div className="h-full flex items-center justify-center text-foreground/40 text-center text-xs px-4">
                        {zones.length === 0 ? 'No zones configured.' : 'All zones nominal. No action needed.'}
                      </div>
                    ) : recommendations.map(rec => (
                      <div 
                        key={rec.id} 
                        onClick={() => setSelectedRecommendation(rec)}
                        className={`p-3 rounded-lg border text-xs cursor-pointer hover:-translate-y-0.5 transition-transform ${
                        rec.severity === 'critical' ? 'bg-danger/10 border-danger/40 hover:bg-danger/20' :
                        rec.severity === 'warning' ? 'bg-warning/10 border-warning/40 hover:bg-warning/20' :
                        'bg-primary/10 border-primary/40 hover:bg-primary/20'
                      }`}>
                        <div className="flex items-start gap-2 mb-1">
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium uppercase ${
                            rec.severity === 'critical' ? 'bg-danger/20 text-danger' :
                            rec.severity === 'warning' ? 'bg-warning/20 text-warning' :
                            'bg-primary/20 text-primary'
                          }`}>{rec.type.replace('_', ' ')}</span>
                        </div>
                        <p className="font-medium text-foreground/90 mb-1 line-clamp-1">{rec.title}</p>
                        <p className="text-foreground/50 text-[10px] truncate">Click to view details</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* AI Recommendation Details Modal */}
        {selectedRecommendation && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm px-4">
            <div className="glass-card max-w-md w-full p-6 animate-in zoom-in-95 duration-200 shadow-2xl border-white/10 relative overflow-hidden">
              <div className={`absolute top-0 left-0 w-full h-1 ${
                selectedRecommendation.severity === 'critical' ? 'bg-danger' :
                selectedRecommendation.severity === 'warning' ? 'bg-warning' :
                'bg-primary'
              }`} />
              
              <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-2">
                   <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                     selectedRecommendation.severity === 'critical' ? 'bg-danger/20 text-danger' :
                     selectedRecommendation.severity === 'warning' ? 'bg-warning/20 text-warning' :
                     'bg-primary/20 text-primary'
                   }`}>
                     {selectedRecommendation.severity === 'critical' ? <AlertTriangle className="w-4 h-4" /> : 
                      selectedRecommendation.severity === 'warning' ? <ShieldAlert className="w-4 h-4" /> :
                      <BrainCircuit className="w-4 h-4" />}
                   </div>
                   <span className={`text-xs px-2 py-0.5 rounded font-medium uppercase ${
                      selectedRecommendation.severity === 'critical' ? 'bg-danger/20 text-danger' :
                      selectedRecommendation.severity === 'warning' ? 'bg-warning/20 text-warning' :
                      'bg-primary/20 text-primary'
                    }`}>{selectedRecommendation.type.replace('_', ' ')}</span>
                </div>
                <button 
                  onClick={() => setSelectedRecommendation(null)}
                  className="p-1 rounded-lg hover:bg-surface text-foreground/50 hover:text-foreground transition-colors"
                >
                  ✕
                </button>
              </div>
              
              <h2 className="text-xl font-semibold mb-3 pr-4 leading-tight">
                {selectedRecommendation.title}
              </h2>
              
              <div className="p-4 rounded-xl bg-surface/50 border border-white/5 mb-5">
                <p className="text-foreground/80 text-sm leading-relaxed">
                  {selectedRecommendation.description}
                </p>
              </div>
              
              <div className="flex justify-end gap-3">
                <button 
                  onClick={() => setSelectedRecommendation(null)}
                  className="px-4 py-2 rounded-lg text-sm font-medium hover:bg-surface text-foreground/70 transition-colors"
                >
                  Dismiss
                </button>
                <button 
                  onClick={() => {
                     // Execute Protocol Logic
                     if (selectedRecommendation.type === 'create_zone' && selectedRecommendation.suggestedZoneRect) {
                        const newZone: Zone = {
                          id: `zone-ai-${Date.now()}`,
                          name: `Overflow ${String.fromCharCode(65 + zones.length)}`,
                          type: 'normal',
                          rect: selectedRecommendation.suggestedZoneRect,
                          capacity: Math.floor((selectedRecommendation.suggestedZoneRect.width * selectedRecommendation.suggestedZoneRect.height) / 100),
                          currentCount: 0,
                          status: 'safe'
                        };
                        setZones(prev => [...prev, newZone]);
                        setAlerts(prev => [{
                          id: `exec-${Date.now()}`,
                          time: new Date().toLocaleTimeString('en-US', { hour12: false }),
                          message: `AI Protocol Executed: Created expansion zone ${newZone.name}.`,
                          type: 'info'
                        }, ...prev]);
                     } else if (selectedRecommendation.type === 'halt_entry') {
                        setHaltedZoneIds(prev => new Set([...prev, selectedRecommendation.targetZoneId]));
                        setAlerts(prev => [{
                          id: `exec-${Date.now()}`,
                          time: new Date().toLocaleTimeString('en-US', { hour12: false }),
                          message: `AI Protocol Executed: Entry halted for Zone ${zones.find(z => z.id === selectedRecommendation.targetZoneId)?.name || 'Unknown'}.`,
                          type: 'warning'
                        }, ...prev]);
                     }
                     
                     setSelectedRecommendation(null);
                  }}
                  className={`px-5 py-2 rounded-lg text-sm font-medium transition-all shadow-lg ${
                     selectedRecommendation.severity === 'critical' ? 'bg-danger text-white hover:bg-danger/90 hover:shadow-danger/20' :
                     selectedRecommendation.severity === 'warning' ? 'bg-warning text-black hover:bg-warning/90 hover:shadow-warning/20' :
                     'bg-primary text-white hover:bg-primary/90 hover:shadow-primary/20'
                  }`}
                >
                  Execute Protocol
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'signboard' && (
          <div className="flex-1 p-6 overflow-hidden">
            <DigitalSignboard zones={signboardData} />
          </div>
        )}
      </main>
    </div>
  );
}

// --- Helper Components ---

function NavButton({ icon, label, active = false, onClick }: { icon: React.ReactNode; label: string; active?: boolean; onClick?: () => void }) {
  return (
    <button onClick={onClick} className={`w-full flex items-center lg:justify-start justify-center gap-3 p-3 rounded-xl transition-all ${
      active ? 'bg-primary/20 text-primary border border-primary/30 shadow-[0_0_15px_rgba(0,112,243,0.15)]' : 'hover:bg-surface-hover text-foreground/60 hover:text-foreground border border-transparent'
    }`}>
      {icon}
      <span className="font-medium hidden lg:block">{label}</span>
    </button>
  );
}

function HeaderPill({ label, value, color = '' }: { label: string; value: string | number; color?: string }) {
  return (
    <div className="glass-card px-4 py-2 flex items-center gap-3">
      <span className="text-sm text-foreground/70">{label}:</span>
      <span className={`font-mono font-bold text-lg ${color}`}>{value}</span>
    </div>
  );
}

function StatCard({ icon, label, value, color, glow }: { icon: React.ReactNode; label: string; value: string | number; color: string; glow: string }) {
  return (
    <div className={`glass-card p-4 flex items-center gap-4 ${glow} transition-all`}>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color} bg-surface/80`}>
        {icon}
      </div>
      <div>
        <p className="text-foreground/50 text-xs uppercase tracking-wider">{label}</p>
        <p className={`text-2xl font-bold font-mono ${color}`}>{value}</p>
      </div>
    </div>
  );
}
