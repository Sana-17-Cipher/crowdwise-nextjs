"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import {
  Activity, Map as MapIcon, Monitor, BrainCircuit, BellRing,
  ShieldAlert, Settings, Users, TrendingUp, AlertTriangle, Zap,
  ArrowUpRight, ArrowDownRight, Minus, Clock, RefreshCw,
  TrendingDown, Wifi, WifiOff, Video
} from "lucide-react";
import BlueprintCanvas from "@/components/BlueprintCanvas";
import DigitalSignboard from "@/components/DigitalSignboard";
import AlertPopup from '@/components/AlertPopup'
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

const CAMERAS = [
  { id: 1, name: 'CAM-01', location: 'Main Entry Gate', online: true, density: 'high' as const },
  { id: 2, name: 'CAM-02', location: 'Central Plaza', online: true, density: 'medium' as const },
  { id: 3, name: 'CAM-03', location: 'North Wing', online: true, density: 'low' as const },
  { id: 4, name: 'CAM-04', location: 'Exit Corridor', online: true, density: 'medium' as const },
  { id: 5, name: 'CAM-05', location: 'VIP Zone', online: false, density: 'low' as const },
  { id: 6, name: 'CAM-06', location: 'Emergency Exit', online: true, density: 'low' as const },
]

const densityColor = { low: '#32d74b', medium: '#ffd60a', high: '#ff453a' }



export default function Dashboard() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'route' | 'signboard'>('dashboard');
  const [zones, setZones] = useState<Zone[]>([]);
  const [predictions, setPredictions] = useState<AIPrediction[]>([]);
  const [recommendations, setRecommendations] = useState<AIRecommendation[]>([]);
  const [selectedRecommendation, setSelectedRecommendation] = useState<AIRecommendation | null>(null);
  const [selectedZone, setSelectedZone] = useState<Zone | null>(null);
  const [history, setHistory] = useState<{ time: string, count: number }[]>([]);
  const [haltedZoneIds, setHaltedZoneIds] = useState<Set<string>>(new Set());
  const [alerts, setAlerts] = useState<AlertLog[]>([
    { id: 'init', time: new Date().toLocaleTimeString('en-US', { hour12: false }), message: 'System initialized. AI monitoring active.', type: 'info' }
  ]);

  const prevDangerZonesRef = useRef<Set<string>>(new Set());

  type GateStatus = 'open' | 'reduced' | 'closed'

  interface Gate {
    id: string
    name: string
    location: string
    flowRate: number
    waitTime: number
    status: GateStatus
  }

  const INITIAL_GATES: Gate[] = [
    { id: 'g1', name: 'Gate 1', location: 'Main Entry', flowRate: 85, waitTime: 12, status: 'open' },
    { id: 'g2', name: 'Gate 2', location: 'Side Entry', flowRate: 45, waitTime: 4, status: 'open' },
    { id: 'g3', name: 'Gate 3', location: 'VIP Entry', flowRate: 25, waitTime: 2, status: 'open' },
  ]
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

  useEffect(() => {
    if (zones.length === 0) return;
    recordDensitySnapshot(zones);
    setPredictions(generatePredictions(zones));
    setRecommendations(generateRecommendations(zones, 900, 600));
    const now = new Date().toLocaleTimeString('en-US', { hour12: false, minute: '2-digit', second: '2-digit' });
    const totalCount = zones.reduce((s, z) => s + z.currentCount, 0);
    setHistory(prev => [...prev.slice(-29), { time: now, count: totalCount }]);
  }, [zones]);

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

  const totalPeople = zones.reduce((s, z) => s + z.currentCount, 0);
  const totalCapacity = zones.reduce((s, z) => s + z.capacity, 0);
  const avgDensity = totalCapacity > 0 ? Math.round((totalPeople / totalCapacity) * 100) : 0;
  const dangerCount = zones.filter(z => z.status === 'danger').length;
  const safeCount = zones.filter(z => z.status === 'safe').length;
  const hasActiveDanger = dangerCount > 0;

  const signboardData: SignboardData[] = useMemo(() => zones.map(z => ({
    zoneName: z.name,
    welcomeMessage: z.status === 'danger' ? 'Please follow alternate routes.' : z.status === 'warning' ? 'Moderate crowd. Expect short delays.' : 'Welcome! Enjoy your visit.',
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
        <div className="flex flex-col items-center gap-2">
          <div className="w-10 h-10 rounded-full bg-surface-hover border border-border flex items-center justify-center overflow-hidden">
            <img src="https://api.dicebear.com/7.x/avataaars/svg?seed=Operator" alt="User" />
          </div>
          <span className="text-[10px] text-foreground/30 hidden lg:block">Operator</span>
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
          <div className="flex gap-3 relative z-10">
            <HeaderPill label="Zones" value={zones.length} color="text-accent" />
            <HeaderPill label="Capacity" value={totalCapacity || '---'} />
          </div>
        </header>

        {/* ===================== DASHBOARD TAB ===================== */}
        {activeTab === 'dashboard' && (
          <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-6">

            {/* Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard icon={<Users className="w-6 h-6" />} label="Total People" value={totalPeople} color="text-primary" glow="shadow-[0_0_20px_rgba(0,112,243,0.15)]" />
              <StatCard icon={<TrendingUp className="w-6 h-6" />} label="Avg Density" value={`${avgDensity}%`} color={avgDensity > 80 ? 'text-danger' : avgDensity > 50 ? 'text-warning' : 'text-success'} glow={avgDensity > 80 ? 'shadow-[0_0_20px_rgba(255,69,58,0.15)]' : ''} />
              <StatCard icon={<AlertTriangle className="w-6 h-6" />} label="Danger Zones" value={dangerCount} color="text-danger" glow={dangerCount > 0 ? 'shadow-[0_0_20px_rgba(255,69,58,0.2)]' : ''} />
              <StatCard icon={<ShieldAlert className="w-6 h-6" />} label="Safe Zones" value={safeCount} color="text-success" glow="" />
            </div>
            {/* Visualizations Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

              {/* Spatial Heatmap */}
              <div className="glass-card p-5">
                <h3 className="text-sm font-semibold border-b border-border pb-3 mb-4 flex items-center gap-2 text-foreground/70 uppercase tracking-widest">
                  <Zap className="w-4 h-4 text-accent" /> Spatial Heatmap
                </h3>
                <div className="grid grid-cols-3 gap-2" style={{ height: '180px' }}>
                  {zones.length === 0 ? (
                    <div className="col-span-3 flex items-center justify-center text-foreground/20 text-xs">
                      No zone data — add zones in SmartRoute
                    </div>
                  ) : (
                    [...Array(Math.max(9, zones.length))].map((_, i) => {
                      const zone = zones[i]
                      if (!zone) return <div key={i} className="bg-surface/10 rounded-lg border border-white/5" />
                      const fill = zone.capacity > 0 ? Math.round((zone.currentCount / zone.capacity) * 100) : 0
                      return (
                        <div
                          key={i}
                          onClick={() => setSelectedZone(zone)}
                          className="rounded-lg border transition-all flex flex-col items-center justify-center p-1 text-center cursor-pointer hover:scale-105"
                          style={{
                            background: zone.status === 'danger' ? 'rgba(255,69,58,0.25)' : zone.status === 'warning' ? 'rgba(255,214,10,0.25)' : 'rgba(50,215,75,0.2)',
                            border: `1px solid ${zone.status === 'danger' ? 'rgba(255,69,58,0.5)' : zone.status === 'warning' ? 'rgba(255,214,10,0.5)' : 'rgba(50,215,75,0.5)'}`,
                            boxShadow: zone.status === 'danger' ? '0 0 12px rgba(255,69,58,0.2)' : 'none',
                          }}
                        >
                          <span style={{ fontSize: '8px', fontWeight: 700, color: 'rgba(255,255,255,0.7)', marginBottom: '2px' }}>
                            {zone.name.length > 8 ? zone.name.substring(0, 8) + '..' : zone.name}
                          </span>
                          <span style={{
                            fontSize: '16px', fontWeight: 800, fontFamily: 'monospace',
                            color: zone.status === 'danger' ? '#ff453a' : zone.status === 'warning' ? '#ffd60a' : '#32d74b'
                          }}>
                            {fill}%
                          </span>
                          <span style={{ fontSize: '8px', color: 'rgba(255,255,255,0.4)' }}>
                            {zone.status === 'danger' ? 'CRITICAL' : zone.status === 'warning' ? 'MODERATE' : 'SAFE'}
                          </span>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>



            </div>

            {/* Zone Monitoring */}
            <div className="glass-card p-5">
              <h3 className="text-sm font-semibold uppercase tracking-widest text-foreground/60 flex items-center gap-2 mb-4">
                <MapIcon className="w-4 h-4 text-accent" /> Zone Monitoring
              </h3>
              {zones.length === 0 ? (
                <p className="text-foreground/30 text-sm text-center py-8">No zones configured. Go to SmartRoute to add zones.</p>
              ) : (
                <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.min(zones.length, 3)}, 1fr)` }}>
                  {zones.map(zone => {
                    const fill = zone.capacity > 0 ? Math.round((zone.currentCount / zone.capacity) * 100) : 0
                    const color = zone.status === 'danger' ? '#ff453a' : zone.status === 'warning' ? '#ffd60a' : '#32d74b'
                    const bg = zone.status === 'danger' ? 'rgba(255,69,58,0.12)' : zone.status === 'warning' ? 'rgba(255,214,10,0.12)' : 'rgba(50,215,75,0.12)'
                    const border = zone.status === 'danger' ? 'rgba(255,69,58,0.4)' : zone.status === 'warning' ? 'rgba(255,214,10,0.4)' : 'rgba(50,215,75,0.4)'
                    return (
                      <button key={zone.id} onClick={() => setSelectedZone(zone)}
                        style={{ background: bg, border: `1px solid ${border}`, borderRadius: '12px', padding: '16px', textAlign: 'left', cursor: 'pointer', transition: 'all 0.2s' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                          <span style={{ fontSize: '13px', fontWeight: 700, color: '#f1f5f9' }}>{zone.name}</span>
                          <span style={{ fontSize: '9px', fontWeight: 700, color, background: `${color}20`, padding: '2px 8px', borderRadius: '4px', letterSpacing: '1px' }}>
                            {zone.type.toUpperCase()}
                          </span>
                        </div>
                        <div style={{ fontSize: '32px', fontWeight: 800, color, fontFamily: 'monospace', lineHeight: 1 }}>{fill}%</div>
                        <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', marginTop: '4px' }}>
                          {zone.currentCount.toLocaleString()} / {zone.capacity.toLocaleString()} people
                        </div>
                        <div style={{ height: '4px', background: 'rgba(255,255,255,0.08)', borderRadius: '2px', marginTop: '10px' }}>
                          <div style={{ height: '4px', borderRadius: '2px', width: `${Math.min(100, fill)}%`, background: color, transition: 'width 0.5s ease' }} />
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '8px' }}>
                          <span style={{ fontSize: '11px', color, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px' }}>
                            {zone.status === 'danger' ? 'Critical' : zone.status === 'warning' ? 'Moderate' : 'Normal'}
                          </span>
                          <span style={{ fontSize: '10px', color: 'rgba(255,255,255,0.3)' }}>Click for detail →</span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Zone Detail Panel — shows when zone is clicked */}
            {selectedZone && (() => {
              const fill = selectedZone.capacity > 0 ? Math.round((selectedZone.currentCount / selectedZone.capacity) * 100) : 0
              const pred = predictions.find(p => p.zoneId === selectedZone.id)
              const color = selectedZone.status === 'danger' ? '#ff453a' : selectedZone.status === 'warning' ? '#ffd60a' : '#32d74b'
              const trendData = Array.from({ length: 7 }, (_, i) => {
                const base = fill - (6 - i) * 4 + Math.floor(Math.random() * 4 - 2)
                return Math.max(0, Math.min(100, base))
              })
              const timeLabels = ['-42m', '-35m', '-28m', '-21m', '-14m', '-7m', 'Now']
              return (
                <div className="glass-card p-5" style={{ border: `1px solid ${color}30`, boxShadow: `0 0 30px ${color}10` }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
                    <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#f1f5f9', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Activity size={16} color={color} />
                      Zone Detail: {selectedZone.name}
                    </h3>
                    <button onClick={() => setSelectedZone(null)}
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', padding: '4px 14px', color: 'rgba(255,255,255,0.5)', cursor: 'pointer', fontSize: '12px' }}>
                      Close
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: '24px' }}>
                    {/* Bar chart */}
                    <div style={{ flex: 2 }}>
                      <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', marginBottom: '12px', fontWeight: 600 }}>
                        Density Trend — 7 Minute Intervals (Last 49 Minutes)
                      </p>
                      <div style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '160px' }}>
                        {trendData.map((val, i) => {
                          const barColor = val <= 65 ? '#32d74b' : val <= 80 ? '#ffd60a' : '#ff453a'
                          return (
                            <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', height: '100%', justifyContent: 'flex-end' }}>
                              <span style={{ fontSize: '9px', color: barColor, fontWeight: 700 }}>{val}%</span>
                              <div style={{ width: '100%', background: barColor, borderRadius: '4px 4px 0 0', height: `${val}%`, opacity: 0.85 }} />
                              <span style={{ fontSize: '9px', color: 'rgba(255,255,255,0.3)' }}>{timeLabels[i]}</span>
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {/* Right panel */}
                    <div style={{ flex: 1, minWidth: '200px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', fontWeight: 600, letterSpacing: '1px', textTransform: 'uppercase' }}>
                        AI Recommendations
                      </p>
                      <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px', padding: '12px' }}>
                        <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', marginBottom: '4px' }}>Current Density</p>
                        <p style={{ fontSize: '32px', fontWeight: 800, color, fontFamily: 'monospace' }}>{fill}%</p>
                      </div>
                      <div style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px', padding: '12px' }}>
                        <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', marginBottom: '4px' }}>Risk Level</p>
                        <p style={{ fontSize: '20px', fontWeight: 700, color }}>
                          {selectedZone.status === 'danger' ? 'Critical' : selectedZone.status === 'warning' ? 'Moderate' : 'Normal'}
                        </p>
                        {pred?.predictedTimeToDanger && (
                          <p style={{ fontSize: '11px', color: '#ff453a', marginTop: '4px' }}>Danger in ~{pred.predictedTimeToDanger} min</p>
                        )}
                      </div>
                      <button
                        onClick={() => {
                          const rec = recommendations.find(r => r.targetZoneId === selectedZone.id)
                          if (rec) { setSelectedRecommendation(rec); setSelectedZone(null); }
                        }}
                        style={{ width: '100%', padding: '10px', borderRadius: '10px', cursor: 'pointer', fontSize: '12px', fontWeight: 600, background: `${color}20`, border: `1px solid ${color}50`, color, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                        <Zap size={13} /> Activate SmartRoute Redirect
                      </button>
                    </div>
                  </div>
                </div>
              )
            })()}

            {/* Live Alerts */}
            <div className={`glass-card p-5 ${hasActiveDanger ? 'border-danger/40 shadow-[0_0_20px_rgba(255,69,58,0.1)]' : ''}`}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <h3 className="text-sm font-semibold uppercase tracking-widest text-foreground/60 flex items-center gap-2">
                  {hasActiveDanger
                    ? <BellRing className="w-4 h-4 text-danger animate-pulse" />
                    : <ShieldAlert className="w-4 h-4 text-foreground/40" />}
                  Live Alerts
                </h3>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.3)' }}>
                    {alerts.length} events
                  </span>
                  <button
                    onClick={() => {
                      setAlerts(prev => [{
                        id: `refresh-${Date.now()}`,
                        time: new Date().toLocaleTimeString('en-US', { hour12: false }),
                        message: 'Dashboard manually refreshed. All sensor feeds nominal.',
                        type: 'info' as const,
                      }, ...prev])
                    }}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 14px', borderRadius: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 600, background: 'rgba(0,112,243,0.15)', border: '1px solid rgba(0,112,243,0.3)', color: '#3b82f6' }}>
                    <RefreshCw size={12} /> Refresh Now
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '260px', overflowY: 'auto' }}>
                {alerts.length === 0 && (
                  <p style={{ fontSize: '12px', color: 'rgba(255,255,255,0.3)', textAlign: 'center', padding: '16px' }}>
                    No alerts — all zones nominal
                  </p>
                )}
                {alerts.map(alert => (
                  <div key={alert.id} style={{
                    padding: '12px 16px',
                    borderRadius: '10px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '12px',
                    background: alert.type === 'danger'
                      ? 'rgba(255,69,58,0.08)'
                      : alert.type === 'warning'
                        ? 'rgba(255,214,10,0.08)'
                        : 'rgba(50,215,75,0.06)',
                    border: `1px solid ${alert.type === 'danger'
                        ? 'rgba(255,69,58,0.25)'
                        : alert.type === 'warning'
                          ? 'rgba(255,214,10,0.25)'
                          : 'rgba(50,215,75,0.15)'
                      }`,
                  }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: 1 }}>
                      {/* Icon */}
                      <div style={{ flexShrink: 0, marginTop: '1px' }}>
                        {alert.type === 'danger'
                          ? <AlertTriangle size={14} color="#ff453a" />
                          : alert.type === 'warning'
                            ? <AlertTriangle size={14} color="#ffd60a" />
                            : <Activity size={14} color="#32d74b" />
                        }
                      </div>
                      {/* Message */}
                      <p style={{
                        fontSize: '13px',
                        color: alert.type === 'danger'
                          ? '#ff453a'
                          : alert.type === 'warning'
                            ? '#ffd60a'
                            : '#32d74b',
                        lineHeight: 1.5,
                        fontWeight: alert.type === 'danger' ? 500 : 400,
                      }}>
                        {alert.message}
                      </p>
                    </div>
                    {/* Time */}
                    <span style={{
                      fontSize: '10px',
                      color: 'rgba(255,255,255,0.25)',
                      fontFamily: 'monospace',
                      flexShrink: 0,
                      marginTop: '2px',
                    }}>
                      {alert.time}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Camera Feeds */}
            <div className="glass-card p-5">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <h3 className="text-sm font-semibold uppercase tracking-widest text-foreground/60 flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-accent" /> Camera Feeds
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#32d74b' }} />
                  <span style={{ fontSize: '11px', color: '#32d74b', fontWeight: 600 }}>
                    {CAMERAS.filter(c => c.online).length}/{CAMERAS.length} ONLINE
                  </span>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
                {CAMERAS.map(cam => (
                  <div key={cam.id} style={{ borderRadius: '10px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.07)' }}>
                    <div style={{
                      height: '90px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative',
                      background: cam.online ? `linear-gradient(135deg, #0d1117 0%, ${densityColor[cam.density]}15 100%)` : '#0d1117',
                    }}>
                      {cam.online && (
                        <div style={{ position: 'absolute', inset: 0, backgroundImage: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.015) 0px, rgba(255,255,255,0.015) 1px, transparent 1px, transparent 4px)' }} />
                      )}
                      <Video size={20} color={cam.online ? densityColor[cam.density] : 'rgba(255,255,255,0.15)'} />
                      <span style={{ fontSize: '9px', color: cam.online ? densityColor[cam.density] : 'rgba(255,255,255,0.15)', marginTop: '4px', fontWeight: 700 }}>
                        {cam.online ? 'LIVE' : 'OFFLINE'}
                      </span>
                      {cam.online && (
                        <div style={{ position: 'absolute', top: '6px', right: '6px', width: '6px', height: '6px', borderRadius: '50%', background: densityColor[cam.density] }} />
                      )}
                    </div>
                    <div style={{ padding: '8px 10px', background: 'rgba(255,255,255,0.02)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '10px', fontWeight: 700, color: '#f1f5f9' }}>{cam.name}</span>
                        {cam.online ? <Wifi size={10} color="#32d74b" /> : <WifiOff size={10} color="rgba(255,255,255,0.2)" />}
                      </div>
                      <p style={{ fontSize: '9px', color: 'rgba(255,255,255,0.35)', marginTop: '2px' }}>{cam.location}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Live Simulation Controls */}
            <div className="glass-card p-5">
              <h3 className="text-sm font-semibold uppercase tracking-widest text-foreground/60 flex items-center gap-2 mb-4">
                <Settings className="w-4 h-4 text-primary" /> Live Simulation Controls
              </h3>
              {zones.length === 0 ? (
                <p className="text-foreground/30 text-sm text-center py-6">Go to SmartRoute to add zones first.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {zones.map(zone => {
                    const fill = zone.capacity > 0 ? Math.round((zone.currentCount / zone.capacity) * 100) : 0
                    const color = zone.status === 'danger' ? '#ff453a' : zone.status === 'warning' ? '#ffd60a' : '#32d74b'
                    return (
                      <div key={zone.id} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: '12px', padding: '14px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: '#f1f5f9' }}>{zone.name}</span>
                          <span style={{ fontSize: '9px', fontWeight: 700, color, background: `${color}20`, padding: '2px 8px', borderRadius: '4px', letterSpacing: '1px' }}>
                            {zone.status.toUpperCase()}
                          </span>
                        </div>
                        <input
                          type="range" min="0" max={Math.max(zone.capacity * 1.5, 100)}
                          value={zone.currentCount}
                          onChange={(e) => handleDensityChange(zone.id, parseInt(e.target.value))}
                          className="w-full h-1.5 rounded-lg cursor-pointer mb-2"
                          style={{ accentColor: color }}
                        />
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'rgba(255,255,255,0.4)' }}>
                          <span>{zone.currentCount} people ({fill}%)</span>
                          <span>Cap: {zone.capacity}</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

          </div>
        )}

        {/* ===================== SMARTROUTE TAB ===================== */}
        {activeTab === 'route' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 px-6 py-5 flex gap-6 overflow-hidden">
              <div className="flex-[3] glass-card flex flex-col relative overflow-hidden border-0 shadow-2xl">
                <BlueprintCanvas zones={zones} onZonesChange={setZones} showRoutes={true} recommendations={recommendations} />
              </div>
              <div className="flex-[1] flex flex-col gap-5 min-w-[300px] overflow-hidden">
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
                            <span className={pred.trend === 'rising' ? 'text-danger' : pred.trend === 'falling' ? 'text-success' : 'text-foreground/40'}>{pred.trend}</span>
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
                              <Clock className="w-3 h-3" /> Danger in ~{pred.predictedTimeToDanger}m
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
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
                      <div key={rec.id} onClick={() => setSelectedRecommendation(rec)}
                        className={`p-3 rounded-lg border text-xs cursor-pointer hover:-translate-y-0.5 transition-transform ${rec.severity === 'critical' ? 'bg-danger/10 border-danger/40 hover:bg-danger/20' : rec.severity === 'warning' ? 'bg-warning/10 border-warning/40 hover:bg-warning/20' : 'bg-primary/10 border-primary/40 hover:bg-primary/20'}`}>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium uppercase ${rec.severity === 'critical' ? 'bg-danger/20 text-danger' : rec.severity === 'warning' ? 'bg-warning/20 text-warning' : 'bg-primary/20 text-primary'}`}>
                          {rec.type.replace('_', ' ')}
                        </span>
                        <p className="font-medium text-foreground/90 mt-1 mb-0.5 line-clamp-1">{rec.title}</p>
                        <p className="text-foreground/50 text-[10px]">Click to view details</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================== AI RECOMMENDATION MODAL ===================== */}
        {selectedRecommendation && (
          <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm px-4">
            <div className="glass-card max-w-lg w-full p-6 shadow-2xl border-white/10 relative overflow-hidden">
              <div className={`absolute top-0 left-0 w-full h-1 ${selectedRecommendation.severity === 'critical' ? 'bg-danger' : selectedRecommendation.severity === 'warning' ? 'bg-warning' : 'bg-primary'}`} />

              <div className="flex justify-between items-start mb-4">
                <div className="flex items-center gap-2">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center ${selectedRecommendation.severity === 'critical' ? 'bg-danger/20 text-danger' : selectedRecommendation.severity === 'warning' ? 'bg-warning/20 text-warning' : 'bg-primary/20 text-primary'}`}>
                    {selectedRecommendation.severity === 'critical' ? <AlertTriangle className="w-4 h-4" /> : selectedRecommendation.severity === 'warning' ? <ShieldAlert className="w-4 h-4" /> : <BrainCircuit className="w-4 h-4" />}
                  </div>
                  <span className={`text-xs px-2 py-0.5 rounded font-medium uppercase ${selectedRecommendation.severity === 'critical' ? 'bg-danger/20 text-danger' : selectedRecommendation.severity === 'warning' ? 'bg-warning/20 text-warning' : 'bg-primary/20 text-primary'}`}>
                    {selectedRecommendation.type.replace('_', ' ')}
                  </span>
                </div>
                <button onClick={() => setSelectedRecommendation(null)} className="p-1 rounded-lg hover:bg-surface text-foreground/50 hover:text-foreground transition-colors">✕</button>
              </div>

              <h2 className="text-xl font-semibold mb-3 pr-4 leading-tight">{selectedRecommendation.title}</h2>

              {/* Selected Zone Info */}
              {(() => {
                const zone = zones.find(z => z.id === selectedRecommendation.targetZoneId)
                if (!zone) return null
                const fill = zone.capacity > 0 ? Math.round((zone.currentCount / zone.capacity) * 100) : 0
                const color = zone.status === 'danger' ? '#ff453a' : zone.status === 'warning' ? '#ffd60a' : '#32d74b'
                return (
                  <div style={{ padding: '12px', borderRadius: '10px', background: 'rgba(0,112,243,0.08)', border: '1px solid rgba(0,112,243,0.2)', marginBottom: '14px' }}>
                    <p style={{ fontSize: '11px', color: '#60a5fa', fontWeight: 600, marginBottom: '6px' }}>Selected Zone: {zone.name}</p>
                    <div style={{ display: 'flex', gap: '20px' }}>
                      <div>
                        <p style={{ fontSize: '10px', color: 'rgba(255,255,255,0.4)' }}>Current Density</p>
                        <p style={{ fontSize: '18px', fontWeight: 700, color, fontFamily: 'monospace' }}>{fill}%</p>
                      </div>
                      <div>
                        <p style={{ fontSize: '10px', color: 'rgba(255,255,255,0.4)' }}>Risk Level</p>
                        <p style={{ fontSize: '18px', fontWeight: 700, color }}>{zone.status === 'danger' ? 'Critical' : zone.status === 'warning' ? 'Moderate' : 'Normal'}</p>
                      </div>
                      <div>
                        <p style={{ fontSize: '10px', color: 'rgba(255,255,255,0.4)' }}>Type</p>
                        <p style={{ fontSize: '18px', fontWeight: 700, color: 'rgba(255,255,255,0.7)', textTransform: 'capitalize' }}>{zone.type}</p>
                      </div>
                    </div>
                  </div>
                )
              })()}

              {/* Suggested Actions */}
              <div style={{ padding: '14px', borderRadius: '10px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)', marginBottom: '16px' }}>
                <p style={{ fontSize: '11px', color: 'rgba(255,255,255,0.5)', fontWeight: 600, marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '1px' }}>
                  Suggested Actions:
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {selectedRecommendation.description.split('\n').map((line, i) => (
                    <p key={i} style={{ fontSize: '13px', color: 'rgba(255,255,255,0.8)', lineHeight: 1.5 }}>{line}</p>
                  ))}
                </div>
              </div>

              {/* Approve / Reject / Execute buttons */}
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                <button
                  onClick={() => {
                    const zone = zones.find(z => z.id === selectedRecommendation.targetZoneId)
                    setAlerts(prev => [{
                      id: `reject-${Date.now()}`,
                      time: new Date().toLocaleTimeString('en-US', { hour12: false }),
                      message: `Protocol REJECTED by operator: "${selectedRecommendation.title}" — No action taken.`,
                      type: 'warning' as const,
                    }, ...prev])
                    setSelectedRecommendation(null)
                  }}
                  style={{ padding: '9px 18px', borderRadius: '10px', background: 'rgba(255,69,58,0.12)', border: '1px solid rgba(255,69,58,0.35)', color: '#ff453a', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}>
                  Reject
                </button>
                <button
                  onClick={() => {
                    const zone = zones.find(z => z.id === selectedRecommendation.targetZoneId)
                    setAlerts(prev => [
                      {
                        id: `approve-${Date.now()}`,
                        time: new Date().toLocaleTimeString('en-US', { hour12: false }),
                        message: `✅ Protocol APPROVED — Sending alerts to field officers assigned to ${zone?.name ?? 'target zone'}. SmartRoute redirect active.`,
                        type: 'info' as const,
                      },
                      {
                        id: `officer-${Date.now()}`,
                        time: new Date().toLocaleTimeString('en-US', { hour12: false }),
                        message: `📲 Officer alert dispatched — SMS + push notification sent to 3 field officers at ${zone?.name ?? 'zone'}. Awaiting acknowledgement.`,
                        type: 'info' as const,
                      },
                      ...prev
                    ])
                    setSelectedRecommendation(null)
                  }}
                  style={{ padding: '9px 18px', borderRadius: '10px', background: 'rgba(50,215,75,0.12)', border: '1px solid rgba(50,215,75,0.35)', color: '#32d74b', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}>
                  Approve &amp; Alert Officers
                </button>
                <button
                  onClick={() => {
                    if (selectedRecommendation.type === 'create_zone' && selectedRecommendation.suggestedZoneRect) {
                      const newZone: Zone = {
                        id: `zone-ai-${Date.now()}`,
                        name: `Overflow ${String.fromCharCode(65 + zones.length)}`,
                        type: 'normal',
                        rect: selectedRecommendation.suggestedZoneRect,
                        capacity: Math.floor((selectedRecommendation.suggestedZoneRect.width * selectedRecommendation.suggestedZoneRect.height) / 100),
                        currentCount: 0,
                        status: 'safe'
                      }
                      setZones(prev => [...prev, newZone])
                      setAlerts(prev => [{ id: `exec-${Date.now()}`, time: new Date().toLocaleTimeString('en-US', { hour12: false }), message: `AI Protocol Executed: Created expansion zone ${newZone.name}.`, type: 'info' as const }, ...prev])
                    } else if (selectedRecommendation.type === 'halt_entry') {
                      setHaltedZoneIds(prev => new Set([...prev, selectedRecommendation.targetZoneId]))
                      setAlerts(prev => [{ id: `exec-${Date.now()}`, time: new Date().toLocaleTimeString('en-US', { hour12: false }), message: `AI Protocol Executed: Entry halted for ${zones.find(z => z.id === selectedRecommendation.targetZoneId)?.name ?? 'zone'}.`, type: 'warning' as const }, ...prev])
                    }
                    setSelectedRecommendation(null)
                  }}
                  className={`px-5 py-2 rounded-lg text-sm font-medium transition-all shadow-lg ${selectedRecommendation.severity === 'critical' ? 'bg-danger text-white hover:bg-danger/90' : selectedRecommendation.severity === 'warning' ? 'bg-warning text-black hover:bg-warning/90' : 'bg-primary text-white hover:bg-primary/90'}`}>
                  Execute Protocol
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ===================== SIGNBOARD TAB ===================== */}
        {activeTab === 'signboard' && (
          <div className="flex-1 p-6 overflow-hidden">
            <DigitalSignboard zones={signboardData} />
          </div>
        )}
      </main>
      <AlertPopup predictions={predictions} />
    </div>
  );
}

function NavButton({ icon, label, active = false, onClick }: { icon: React.ReactNode; label: string; active?: boolean; onClick?: () => void }) {
  return (
    <button onClick={onClick} className={`w-full flex items-center lg:justify-start justify-center gap-3 p-3 rounded-xl transition-all ${active ? 'bg-primary/20 text-primary border border-primary/30 shadow-[0_0_15px_rgba(0,112,243,0.15)]' : 'hover:bg-surface-hover text-foreground/60 hover:text-foreground border border-transparent'}`}>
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
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color} bg-surface/80`}>{icon}</div>
      <div>
        <p className="text-foreground/50 text-xs uppercase tracking-wider">{label}</p>
        <p className={`text-2xl font-bold font-mono ${color}`}>{value}</p>
      </div>
    </div>
  );
}