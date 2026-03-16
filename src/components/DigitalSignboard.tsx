"use client";

import React from 'react';
import { Clock, Users, MapPin, Wifi, AlertTriangle } from 'lucide-react';
import { SignboardData } from '@/lib/types';

interface DigitalSignboardProps {
  zones: SignboardData[];
}

export default function DigitalSignboard({ zones }: DigitalSignboardProps) {
  const [currentTime, setCurrentTime] = React.useState(new Date());
  const [activeZoneIndex, setActiveZoneIndex] = React.useState(0);

  React.useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Auto-cycle through zones every 5 seconds
  React.useEffect(() => {
    if (zones.length <= 1) return;
    const cycler = setInterval(() => {
      setActiveZoneIndex(prev => (prev + 1) % zones.length);
    }, 5000);
    return () => clearInterval(cycler);
  }, [zones.length]);

  if (zones.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <div className="text-center">
          <Wifi className="w-16 h-16 text-foreground/20 mx-auto mb-4" />
          <p className="text-foreground/40 text-lg">No zones configured yet.</p>
          <p className="text-foreground/30 text-sm mt-2">Draw zones on the blueprint to generate signboard data.</p>
        </div>
      </div>
    );
  }

  const activeZone = zones[activeZoneIndex] || zones[0];

  const levelColor = activeZone.crowdLevel === 'danger'
    ? 'text-danger' : activeZone.crowdLevel === 'warning'
    ? 'text-warning' : 'text-success';

  const levelBg = activeZone.crowdLevel === 'danger'
    ? 'bg-danger/10 border-danger/40' : activeZone.crowdLevel === 'warning'
    ? 'bg-warning/10 border-warning/40' : 'bg-success/10 border-success/40';

  const levelGlow = activeZone.crowdLevel === 'danger'
    ? 'shadow-[0_0_60px_rgba(255,69,58,0.3)]' : activeZone.crowdLevel === 'warning'
    ? 'shadow-[0_0_60px_rgba(255,214,10,0.2)]' : 'shadow-[0_0_60px_rgba(50,215,75,0.2)]';

  return (
    <div className="w-full h-full flex flex-col">
      {/* Signboard Preview */}
      <div className={`flex-1 rounded-2xl border-2 ${levelBg} ${levelGlow} p-8 flex flex-col justify-between relative overflow-hidden transition-all duration-700`}>
        {/* Animated background pattern */}
        <div className="absolute inset-0 opacity-[0.03]" style={{
          backgroundImage: `radial-gradient(circle at 2px 2px, white 1px, transparent 0)`,
          backgroundSize: '32px 32px',
        }} />

        {/* Top bar */}
        <div className="flex justify-between items-start z-10">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-success animate-pulse-slow" />
            <span className="text-foreground/50 text-sm font-mono">LIVE</span>
          </div>
          <div className="text-right">
            <p className="font-mono text-2xl font-bold tracking-wider">{currentTime.toLocaleTimeString('en-US', { hour12: false })}</p>
            <p className="text-foreground/40 text-xs mt-1">{currentTime.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</p>
          </div>
        </div>

        {/* Main content */}
        <div className="flex-1 flex flex-col items-center justify-center z-10 gap-6">
          <div className="text-center">
            <p className="text-foreground/50 text-sm uppercase tracking-[0.3em] mb-3">Welcome to</p>
            <h2 className="text-5xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white via-white to-white/60 leading-tight">
              {activeZone.zoneName}
            </h2>
            <p className="text-foreground/40 mt-2 text-lg">{activeZone.welcomeMessage}</p>
          </div>

          {/* Wait time display */}
          <div className={`glass-card px-8 py-5 flex items-center gap-5 ${levelGlow}`}>
            <Clock className={`w-8 h-8 ${levelColor}`} />
            <div>
              <p className="text-foreground/50 text-xs uppercase tracking-wider">Estimated Wait</p>
              <p className={`text-3xl font-bold font-mono ${levelColor}`}>
                {activeZone.waitTimeMinutes === 0 ? 'No Wait' : `~${activeZone.waitTimeMinutes} min`}
              </p>
            </div>
          </div>

          {/* Crowd status */}
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <Users className={`w-5 h-5 ${levelColor}`} />
              <span className="text-foreground/60 text-sm">
                <span className="font-mono font-bold text-lg text-foreground">{activeZone.currentCount}</span> / {activeZone.capacity}
              </span>
            </div>
            <div className={`px-3 py-1 rounded-full text-xs font-medium uppercase tracking-wider ${
              activeZone.crowdLevel === 'danger' ? 'bg-danger/20 text-danger' :
              activeZone.crowdLevel === 'warning' ? 'bg-warning/20 text-warning' :
              'bg-success/20 text-success'
            }`}>
              {activeZone.crowdLevel === 'danger' ? '⚠ Overcrowded' :
               activeZone.crowdLevel === 'warning' ? '⏳ Moderate' : '✓ Low Traffic'}
            </div>
          </div>

          {activeZone.crowdLevel === 'danger' && (
            <div className="flex items-center gap-2 text-danger animate-pulse text-sm mt-2">
              <AlertTriangle className="w-4 h-4" />
              <span>Please follow staff directions. Alternative routes are active.</span>
            </div>
          )}
        </div>

        {/* Zone selector tabs */}
        {zones.length > 1 && (
          <div className="flex gap-2 justify-center z-10">
            {zones.map((z, i) => (
              <button
                key={z.zoneName + i}
                onClick={() => setActiveZoneIndex(i)}
                className={`px-4 py-2 rounded-lg text-xs font-medium transition-all flex items-center gap-2 ${
                  i === activeZoneIndex
                    ? 'bg-primary/20 text-primary border border-primary/30'
                    : 'bg-surface/50 text-foreground/50 hover:bg-surface-hover border border-transparent'
                }`}
              >
                <MapPin className="w-3 h-3" />
                {z.zoneName}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
