"use client";

import React, { useState, useEffect } from 'react';
import useSWR from 'swr';
import { useAuth } from './AuthProvider';

interface BookingModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConfirm: (dates: string[], startTime: string, endTime: string) => void;
    seatId?: number | null;
    initialDates?: string[];
}

interface SeatBooking {
    userId: string;
    userName: string;
    date: string;
}

const generateTimeOptions = () => {
    const times = [];
    for (let hour = 9; hour <= 21; hour++) {
        for (let minute = 0; minute < 60; minute += 15) {
            if (hour === 21 && minute > 0) break;
            const h = hour % 12 || 12;
            const ampm = hour < 12 ? 'AM' : 'PM';
            const m = minute.toString().padStart(2, '0');
            times.push(`${h}:${m} ${ampm}`);
        }
    }
    return times;
};

export default function BookingModal({ isOpen, onClose, onConfirm, seatId, initialDates }: BookingModalProps) {
    const { user } = useAuth();
    const timeOptions = generateTimeOptions();
    const [selectedDates, setSelectedDates] = useState<string[]>([]);
    const [startTime, setStartTime] = useState("09:00 AM");
    const [endTime, setEndTime] = useState("06:00 PM");
    const [currentMonth, setCurrentMonth] = useState(new Date());
    const [isReviewOpen, setIsReviewOpen] = useState(false);

    // Fetch bookings only if seatId is provided, now time-aware
    const { data: seatData } = useSWR(
        isOpen && seatId ? `/api/seats?seatId=${seatId}&startTime=${startTime}&endTime=${endTime}` : null,
        (url: string) => fetch(url).then(res => res.json())
    );

    useEffect(() => {
        if (!isOpen) {
            setSelectedDates([]);
            setCurrentMonth(new Date());
            setIsReviewOpen(false);
            setStartTime("09:00 AM");
            setEndTime("06:00 PM");
        } else if (initialDates && initialDates.length > 0) {
            setSelectedDates(initialDates);
            // If we have dates and a seat, go straight to review
            if (seatId) {
                setIsReviewOpen(true);
            }
        }
    }, [isOpen, initialDates, seatId]);

    const getISTDate = (offset: number = 0) => {
        const now = new Date();
        const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
        const istDate = new Date(utc + (3600000 * 5.5));
        istDate.setDate(istDate.getDate() + offset);
        return istDate.toISOString().split('T')[0];
    };

    const isWeekend = (dateStr: string) => {
        const date = new Date(dateStr + 'T00:00:00');
        const day = date.getDay();
        return day === 0 || day === 6; // Sunday or Saturday
    };

    const todayStr = getISTDate();

    const isDateBookedByMe = (dateStr: string) => {
        return seatData?.bookings?.some((b: SeatBooking) => b.date === dateStr && b.userId === user?.id);
    };

    const isDateBookedByOthers = (dateStr: string) => {
        return seatData?.bookings?.some((b: SeatBooking) => b.date === dateStr && b.userId !== user?.id);
    };

    const toggleDate = (dateStr: string) => {
        if (dateStr < todayStr) return; // Can't book past dates
        if (isWeekend(dateStr)) return; // Skip weekends
        if (isDateBookedByOthers(dateStr)) return; // Can't book if taken by others
        if (isDateBookedByMe(dateStr)) return; // Already booked by me

        if (selectedDates.includes(dateStr)) {
            setSelectedDates(selectedDates.filter(d => d !== dateStr));
        } else {
            setSelectedDates([...selectedDates, dateStr].sort());
        }
    };

    const handleConfirm = () => {
        if (selectedDates.length > 0) {
            onConfirm(selectedDates, startTime, endTime);
            onClose();
        }
    };

    const formatDate = (dateStr: string) => {
        const date = new Date(dateStr + 'T00:00:00');
        return date.toLocaleDateString('en-IN', {
            weekday: 'short',
            month: 'short',
            day: 'numeric'
        });
    };

    // Calendar Generation Logic
    const generateCalendarDays = () => {
        const year = currentMonth.getFullYear();
        const month = currentMonth.getMonth();
        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        const days = [];
        // Empty slots for previous month
        for (let i = 0; i < firstDay; i++) {
            days.push(<div key={`empty-${i}`} className="h-10 lg:h-12"></div>);
        }

        for (let d = 1; d <= daysInMonth; d++) {
            const dateObj = new Date(year, month, d);
            const dateStr = dateObj.toISOString().split('T')[0];
            const isToday = dateStr === todayStr;
            const isPast = dateStr < todayStr;
            const isSatSun = isWeekend(dateStr);
            const isSelected = selectedDates.includes(dateStr);
            const bookedByMe = isDateBookedByMe(dateStr);
            const bookedByOthers = isDateBookedByOthers(dateStr);

            let bgColor = "hover:bg-white/10";
            let textColor = "text-white/80";
            let borderColor = "border-white/5";
            let statusLabel = "";

            if (isPast || isSatSun) {
                textColor = "text-white/20";
                bgColor = "cursor-not-allowed opacity-30";
                if (isSatSun && !isPast) statusLabel = "Off";
            } else if (bookedByOthers) {
                bgColor = "bg-red-500/10 cursor-not-allowed";
                textColor = "text-red-400/50";
                borderColor = "border-red-500/20";
                statusLabel = "Taken";
            } else if (bookedByMe) {
                bgColor = "bg-slate-500/20 cursor-not-allowed";
                textColor = "text-slate-400";
                borderColor = "border-slate-500/30";
                statusLabel = "Yours";
            } else if (isSelected) {
                bgColor = "bg-emerald-500 shadow-lg shadow-emerald-500/20 scale-105 z-10 animate-pulse";
                textColor = "text-black font-bold";
                borderColor = "border-emerald-300";
                statusLabel = "New";
            } else {
                bgColor = "bg-green-500/5 hover:bg-green-500/20 cursor-pointer";
                textColor = "text-green-400/70 hover:text-green-400";
                borderColor = "border-green-500/10";
                statusLabel = "Free";
            }

            days.push(
                <div
                    key={dateStr}
                    onClick={() => toggleDate(dateStr)}
                    className={`relative group h-12 lg:h-14 rounded-xl border ${borderColor} ${bgColor} flex flex-col items-center justify-center transition-all duration-200 overflow-hidden ${isSelected ? 'ring-2 ring-emerald-400/50' : ''}`}
                >
                    <span className={`text-[13px] lg:text-sm ${isToday ? 'bg-blue-500 text-white w-6 h-6 rounded-full flex items-center justify-center font-bold' : ''}`}>
                        {d}
                    </span>
                    <span className="text-[7px] lg:text-[8px] uppercase tracking-tighter opacity-70 font-bold">
                        {statusLabel}
                    </span>
                </div>
            );
        }
        return days;
    };

    const nextMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
    const prevMonth = () => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 lg:p-4 bg-black/90 backdrop-blur-xl animate-in fade-in duration-300">
            <div className="relative w-full max-w-[500px] max-h-[90vh] flex flex-col">
                <div className="absolute inset-0 bg-emerald-500/10 rounded-3xl blur-3xl"></div>

                <div className="relative glass-panel rounded-[2rem] flex flex-col overflow-hidden border border-white/10 shadow-2xl bg-slate-950/80">
                    {!isReviewOpen ? (
                        <>
                            {/* Header */}
                            <div className="p-5 lg:p-6 border-b border-white/5 flex items-center justify-between">
                                <div>
                                    <h2 className="text-lg lg:text-xl font-bold text-white leading-tight">
                                        {seatId ? `Seat ${seatId} Booking` : 'Select Stay Details'}
                                    </h2>
                                    <div className="flex items-center gap-1.5 mt-0.5">
                                        <div className="w-1 h-1 lg:w-1.5 lg:h-1.5 rounded-full bg-emerald-400 animate-pulse"></div>
                                        <span className="text-[9px] lg:text-[10px] uppercase tracking-widest text-emerald-400/60 font-mono">
                                            {seatId ? 'Finalizing Seat' : 'Universal Planning'}
                                        </span>
                                    </div>
                                </div>
                                <button onClick={onClose} className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/30 hover:text-white transition-all">
                                    <svg className="w-4 h-4 lg:w-5 lg:h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto custom-scrollbar">
                                {/* Time Selection Section */}
                                <div className="p-5 lg:p-6 bg-white/5 border-b border-white/5">
                                    <label className="block text-[10px] font-bold text-white/30 uppercase tracking-widest mb-3">Universal Timing (9 AM - 9 PM)</label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                                        <div>
                                            <div className="text-[8px] text-white/20 uppercase mb-1 ml-1">From</div>
                                            <div className="relative group">
                                                <select
                                                    value={startTime}
                                                    onChange={(e) => setStartTime(e.target.value)}
                                                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-emerald-500/50 transition-all appearance-none cursor-pointer hover:bg-white/10"
                                                >
                                                    {timeOptions.map(t => <option key={`start-${t}`} value={t} className="bg-slate-900 border-none">{t}</option>)}
                                                </select>
                                                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-white/20">
                                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                                                </div>
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[8px] text-white/20 uppercase mb-1 ml-1">To</div>
                                            <div className="relative group">
                                                <select
                                                    value={endTime}
                                                    onChange={(e) => setEndTime(e.target.value)}
                                                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-xs text-white focus:outline-none focus:border-emerald-500/50 transition-all appearance-none cursor-pointer hover:bg-white/10"
                                                >
                                                    {timeOptions.map(t => <option key={`end-${t}`} value={t} className="bg-slate-900 border-none">{t}</option>)}
                                                </select>
                                                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-white/20">
                                                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="p-4 lg:p-5">
                                    <div className="flex items-center justify-between mb-4 lg:mb-6">
                                        <h3 className="text-sm lg:text-base font-bold text-white uppercase tracking-tight">
                                            {currentMonth.toLocaleDateString('default', { month: 'long', year: 'numeric' })}
                                        </h3>
                                        <div className="flex gap-1.5">
                                            <button onClick={prevMonth} className="p-2 rounded-lg hover:bg-white/5 text-white/40 transition-colors"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg></button>
                                            <button onClick={nextMonth} className="p-2 rounded-lg hover:bg-white/5 text-white/40 transition-colors"><svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg></button>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-7 gap-1 lg:gap-1.5 mb-2">
                                        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, idx) => (
                                            <div key={idx} className="text-center text-[10px] font-black text-white/20 uppercase py-1">{day}</div>
                                        ))}
                                    </div>
                                    <div className="grid grid-cols-7 gap-1 lg:gap-1.5 mb-2">
                                        {generateCalendarDays()}
                                    </div>
                                </div>
                            </div>
                            <div className="p-4 lg:p-5 border-t border-white/5 flex gap-2 lg:gap-3 bg-slate-950/50">
                                <button onClick={onClose} className="flex-1 py-2.5 lg:py-3 text-[10px] lg:text-xs font-bold text-white/40 uppercase tracking-widest hover:text-white transition-colors">Cancel</button>
                                <button
                                    onClick={() => setIsReviewOpen(true)}
                                    disabled={selectedDates.length === 0}
                                    className="flex-[2] py-3 lg:py-4 rounded-xl lg:rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-400 text-black font-black text-xs lg:text-sm uppercase tracking-widest shadow-xl shadow-emerald-500/20 disabled:opacity-20 transition-all active:scale-95"
                                >
                                    Review ({selectedDates.length} Days)
                                </button>
                            </div>
                        </>
                    ) : (
                        <>
                            {/* Review View */}
                            <div className="p-6 lg:p-10">
                                <button onClick={() => setIsReviewOpen(false)} className="mb-6 flex items-center gap-2 text-emerald-400 hover:text-emerald-300 transition-colors">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7 7-7" /></svg>
                                    <span className="text-xs font-bold uppercase tracking-widest">Back to Calendar</span>
                                </button>

                                <h2 className="text-2xl lg:text-3xl font-black text-white mb-1 tracking-tighter">Review & Confirm</h2>
                                <p className="text-white/40 text-xs lg:text-sm mb-6">You're booking {seatId ? `Seat ${seatId}` : 'multiple days'} with the following details:</p>

                                <div className="space-y-4 mb-8">
                                    <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between">
                                        <div>
                                            <div className="text-[10px] uppercase tracking-widest text-emerald-400/60 font-bold mb-1">Time Window</div>
                                            <div className="text-lg font-black text-white">{startTime} — {endTime}</div>
                                        </div>
                                        <div className="w-10 h-10 rounded-xl bg-emerald-500 text-black flex items-center justify-center font-black">
                                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                        </div>
                                    </div>

                                    <div className="max-h-[180px] overflow-y-auto pr-2 space-y-2 custom-scrollbar">
                                        {selectedDates.map(date => (
                                            <div key={date} className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10 group">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-white text-xs font-bold">
                                                        {new Date(date).getDate()}
                                                    </div>
                                                    <div>
                                                        <div className="text-xs text-white font-bold">{formatDate(date).split(',')[0]}</div>
                                                        <div className="text-[9px] text-white/30">{new Date(date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</div>
                                                    </div>
                                                </div>
                                                <button onClick={() => toggleDate(date)} className="p-1.5 text-white/20 hover:text-red-400 transition-all">
                                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <button
                                    onClick={handleConfirm}
                                    className="w-full py-4 lg:py-5 rounded-[1.5rem] bg-white text-black font-black text-sm lg:text-base uppercase tracking-widest shadow-2xl hover:bg-emerald-400 transition-all active:scale-95"
                                >
                                    {seatId ? `Confirm Booking (Seat ${seatId})` : `Set Schedule for ${selectedDates.length} Days`}
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
