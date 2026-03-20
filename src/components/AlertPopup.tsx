'use client'
import { useEffect, useState } from 'react'
import { AIPrediction } from '@/lib/types'

interface Alert {
    id: string
    zoneName: string
    fillPercent: number
    minsToWarning: number | null
    minsToDanger: number | null
    severity: 'warning' | 'critical'
}

interface Props {
    predictions: AIPrediction[]
}

const shown = new Map<string, number>() // zoneId -> last shown timestamp

export default function AlertPopup({ predictions }: Props) {
    const [alerts, setAlerts] = useState<Alert[]>([])

    useEffect(() => {
        const now = Date.now()
        const newAlerts: Alert[] = []

        for (const p of predictions) {
            const lastShown = shown.get(p.zoneId) || 0
            const cooldown = 2 * 60 * 1000 // 2 minutes between repeat alerts

            if (now - lastShown < cooldown) continue

            // Warning zone approaching danger
            if (
                p.currentFillPercent >= 50 &&
                p.currentFillPercent < 80 &&
                p.predictedTimeToDanger !== null &&
                p.predictedTimeToDanger <= 15
            ) {
                shown.set(p.zoneId, now)
                newAlerts.push({
                    id: `${p.zoneId}-${now}`,
                    zoneName: p.zoneName,
                    fillPercent: p.currentFillPercent,
                    minsToWarning: p.predictedTimeToWarning,
                    minsToDanger: p.predictedTimeToDanger,
                    severity: 'warning',
                })
            }

            // Already danger
            if (p.currentFillPercent >= 80) {
                shown.set(p.zoneId, now)
                newAlerts.push({
                    id: `${p.zoneId}-${now}`,
                    zoneName: p.zoneName,
                    fillPercent: p.currentFillPercent,
                    minsToWarning: null,
                    minsToDanger: p.predictedTimeToDanger,
                    severity: 'critical',
                })
            }
        }

        if (newAlerts.length > 0) {
            setAlerts(prev => [...prev, ...newAlerts])

            // Auto dismiss after 8 seconds
            setTimeout(() => {
                setAlerts(prev =>
                    prev.filter(a => !newAlerts.find(n => n.id === a.id))
                )
            }, 8000)
        }
    }, [predictions])

    const dismiss = (id: string) => {
        setAlerts(prev => prev.filter(a => a.id !== id))
    }

    if (alerts.length === 0) return null

    return (
        <div style={{
            position: 'fixed',
            top: '80px',
            right: '24px',
            zIndex: 9999,
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            maxWidth: '380px',
        }}>
            {alerts.map(alert => (
                <div key={alert.id} style={{
                    background: alert.severity === 'critical'
                        ? 'rgba(239,68,68,0.12)'
                        : 'rgba(245,158,11,0.12)',
                    border: `1px solid ${alert.severity === 'critical'
                        ? 'rgba(239,68,68,0.4)'
                        : 'rgba(245,158,11,0.4)'}`,
                    borderRadius: '12px',
                    padding: '16px',
                    backdropFilter: 'blur(12px)',
                    animation: 'slideIn 0.3s ease',
                }}>
                    {/* Header */}
                    <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: '8px',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{
                                width: '8px', height: '8px', borderRadius: '50%',
                                background: alert.severity === 'critical' ? '#ef4444' : '#f59e0b',
                                animation: 'pulse-dot 1.5s infinite',
                            }} />
                            <span style={{
                                fontSize: '11px',
                                fontWeight: 700,
                                letterSpacing: '1px',
                                color: alert.severity === 'critical' ? '#f87171' : '#fbbf24',
                            }}>
                                {alert.severity === 'critical' ? 'CRITICAL ALERT' : 'PRECAUTION ALERT'}
                            </span>
                        </div>
                        <button
                            onClick={() => dismiss(alert.id)}
                            style={{
                                background: 'none',
                                border: 'none',
                                color: '#64748b',
                                cursor: 'pointer',
                                fontSize: '16px',
                                lineHeight: 1,
                                padding: '0 4px',
                            }}>
                            ×
                        </button>
                    </div>

                    {/* Message */}
                    <p style={{
                        fontSize: '13px',
                        color: '#f1f5f9',
                        lineHeight: 1.5,
                        marginBottom: '10px',
                    }}>
                        {alert.severity === 'warning' ? (
                            <>
                                <strong>{alert.zoneName}</strong> is at{' '}
                                <strong style={{ color: '#fbbf24' }}>{alert.fillPercent}%</strong> capacity
                                {alert.minsToDanger !== null && (
                                    <> and will reach critical levels in approximately{' '}
                                        <strong style={{ color: '#fbbf24' }}>{alert.minsToDanger} minutes</strong></>
                                )}
                                . Please take precaution.
                            </>
                        ) : (
                            <>
                                <strong>{alert.zoneName}</strong> is at{' '}
                                <strong style={{ color: '#f87171' }}>{alert.fillPercent}%</strong> capacity.
                                Immediate crowd diversion required.
                            </>
                        )}
                    </p>

                    {/* Progress bar */}
                    <div style={{
                        height: '4px',
                        borderRadius: '2px',
                        background: 'rgba(255,255,255,0.08)',
                    }}>
                        <div style={{
                            height: '4px',
                            borderRadius: '2px',
                            width: `${Math.min(100, alert.fillPercent)}%`,
                            background: alert.severity === 'critical' ? '#ef4444' : '#f59e0b',
                            transition: 'width 0.5s ease',
                        }} />
                    </div>
                    <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        marginTop: '4px',
                        fontSize: '10px',
                        color: '#64748b',
                    }}>
                        <span>{alert.fillPercent}% filled</span>
                        <span>Capacity threshold: 80%</span>
                    </div>
                </div>
            ))}

            <style>{`
        @keyframes slideIn {
          from { opacity: 0; transform: translateX(40px); }
          to   { opacity: 1; transform: translateX(0); }
        }
      `}</style>
        </div>
    )
}