"use client";

import React, { useState } from 'react';

interface TimeSelectionModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (startTime: string, endTime: string) => void;
    date: string;
    seatId: number;
}

const generateTimeOptions = () => {
    const times = [];
    for (let hour = 9; hour <= 21; hour++) {
        for (let minute = 0; minute < 60; minute += 15) {
            if (hour === 21 && minute > 0) break; // End at exactly 09:00 PM
            const h = hour % 12 || 12;
            const ampm = hour < 12 ? 'AM' : 'PM';
            const m = minute.toString().padStart(2, '0');
            times.push(`${h}:${m} ${ampm}`);
        }
    }
    return times;
};

export default function TimeSelectionModal({ isOpen, onClose, onConfirm, date, seatId }: TimeSelectionModalProps) {
    const timeOptions = generateTimeOptions();
    const [startTime, setStartTime] = useState("09:00 AM");
    const [endTime, setEndTime] = useState("06:00 PM");

    if (!isOpen) return null;

    const handleConfirm = () => {
        onConfirm(startTime, endTime);
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2 lg:p-4 bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-300">
            <div className="glass-panel w-full max-w-md rounded-[2rem] border border-white/10 p-6 lg:p-10 shadow-2xl animate-in zoom-in-95 duration-300">
                {/* Header */}
                <div className="text-center mb-6 lg:mb-8">
                    <div className="w-14 h-14 lg:w-16 lg:h-16 bg-gradient-to-br from-emerald-400 to-cyan-500 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-emerald-500/20">
                        <svg className="w-7 h-7 lg:w-8 lg:h-8 text-black" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                    </div>
                    <h2 className="text-xl lg:text-2xl font-bold text-white mb-1 tracking-tight">Select Time Range</h2>
                    <p className="text-white/40 text-[11px] lg:text-sm">Booking Seat {seatId} for {new Date(date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', weekday: 'short' })}</p>
                </div>

                {/* Form */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:gap-6">
                    <div>
                        <label className="block text-[10px] font-bold text-white/30 uppercase tracking-widest mb-2">Start Time</label>
                        <div className="relative group">
                            <select
                                value={startTime}
                                onChange={(e) => setStartTime(e.target.value)}
                                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-emerald-500/50 transition-all appearance-none cursor-pointer hover:bg-white/10"
                            >
                                {timeOptions.map(t => <option key={`start-${t}`} value={t} className="bg-slate-900 border-none">{t}</option>)}
                            </select>
                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-white/20 group-hover:text-white/40 transition-colors">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                            </div>
                        </div>
                    </div>

                    <div>
                        <label className="block text-[10px] font-bold text-white/30 uppercase tracking-widest mb-2">End Time</label>
                        <div className="relative group">
                            <select
                                value={endTime}
                                onChange={(e) => setEndTime(e.target.value)}
                                className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-emerald-500/50 transition-all appearance-none cursor-pointer hover:bg-white/10"
                            >
                                {timeOptions.map(t => <option key={`end-${t}`} value={t} className="bg-slate-900 border-none">{t}</option>)}
                            </select>
                            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-white/20 group-hover:text-white/40 transition-colors">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Info Note */}
                <div className="mt-6 p-4 rounded-xl bg-emerald-500/5 border border-emerald-500/10">
                    <div className="flex gap-3 text-xs text-emerald-400">
                        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                        <p>Available slots from 09:00 AM to 09:00 PM.</p>
                    </div>
                </div>

                {/* Actions */}
                <div className="grid grid-cols-2 gap-3 lg:gap-4 mt-8">
                    <button
                        onClick={onClose}
                        className="py-3 lg:py-4 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 font-bold text-xs lg:text-sm transition-all border border-white/5 uppercase tracking-widest"
                    >
                        CANCEL
                    </button>
                    <button
                        onClick={handleConfirm}
                        className="py-3 lg:py-4 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-white font-bold text-xs lg:text-sm shadow-lg shadow-emerald-500/20 hover:shadow-emerald-500/40 hover:scale-[1.02] active:scale-95 transition-all uppercase tracking-widest"
                    >
                        CONFIRM
                    </button>
                </div>
            </div>
        </div>
    );
}
