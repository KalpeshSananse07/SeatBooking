"use client";

import React, { useState, useEffect } from 'react';
import useSWR from 'swr';
import Seat from './components/Seat';
import { useAuth } from './components/AuthProvider';
import Link from 'next/link';
import { toast } from 'sonner';
import BookingModal from './components/BookingModal';
import TimeSelectionModal from './components/TimeSelectionModal';
import { useRouter } from 'next/navigation';

const fetcher = (url: string) => fetch(url).then((res) => {
    if (!res.ok) return res.json().then(e => { throw new Error(e.message || 'Error fetching data') });
    return res.json();
});

interface SeatData {
    id: number;
    dates?: string[];
    status: 'available' | 'booked' | 'locked';
    bookedBy: string | null;
    bookedUserName?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    lockedBy: string | null;
    lockExpiresAt: number | null;
}

interface UserBooking {
    seatId: number;
    userId: string;
    userName: string;
    date: string;
    time: string;
}

export default function Home() {
    const { user, logout, isLoading: authLoading } = useAuth();
    const router = useRouter();
    const [selectedDates, setSelectedDates] = useState<string[]>([]);
    const [bookingMode, setBookingMode] = useState<'quick' | 'planned'>('quick');
    const [actionLoading, setActionLoading] = useState<number | null>(null);
    const [currentTime, setCurrentTime] = useState<string>('');
    const [currentDate, setCurrentDate] = useState<string>('');
    const [showBookings, setShowBookings] = useState(false);
    const [showModal, setShowModal] = useState(false);
    const [selectedSeat, setSelectedSeat] = useState<number | null>(null);
    const [showTimeModal, setShowTimeModal] = useState(false);
    const [plannedStartTime, setPlannedStartTime] = useState("09:00 AM");
    const [plannedEndTime, setPlannedEndTime] = useState("06:00 PM");
    const [quickBookDate, setQuickBookDate] = useState<string>('');

    useEffect(() => {
        const today = new Date();
        const utc = today.getTime() + (today.getTimezoneOffset() * 60000);
        const istDate = new Date(utc + (3600000 * 5.5));
        const dateStr = istDate.toISOString().split('T')[0];
        setSelectedDates([dateStr]);
    }, []);

    const { data, error, mutate } = useSWR<{ seats: SeatData[], userBookings?: UserBooking[] }>(
        selectedDates.length > 0 && user
            ? `/api/seats?dates=${selectedDates.join(',')}&userId=${user.id}${bookingMode === 'planned' ? `&startTime=${plannedStartTime}&endTime=${plannedEndTime}` : ''}`
            : selectedDates.length > 0
                ? `/api/seats?dates=${selectedDates.join(',')}${bookingMode === 'planned' ? `&startTime=${plannedStartTime}&endTime=${plannedEndTime}` : ''}`
                : null,
        fetcher,
        { refreshInterval: 1000 }
    );

    const seats = data?.seats;
    const userBookings = data?.userBookings || [];
    const myLockedSeat = seats?.find(s => s.status === 'locked' && s.lockedBy === user?.id);
    const [timeLeft, setTimeLeft] = useState(0);

    useEffect(() => {
        const updateTime = () => {
            const now = new Date();
            const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
            const istDate = new Date(utc + (3600000 * 5.5));
            setCurrentTime(istDate.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
            setCurrentDate(istDate.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' }));
        };
        updateTime();
        const interval = setInterval(updateTime, 1000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (!myLockedSeat || !myLockedSeat.lockExpiresAt) {
            setTimeLeft(0);
            return;
        }
        const interval = setInterval(() => {
            const diff = Math.max(0, Math.floor((myLockedSeat.lockExpiresAt! - Date.now()) / 1000));
            setTimeLeft(diff);
            if (diff <= 0) mutate();
        }, 1000);
        return () => clearInterval(interval);
    }, [myLockedSeat, mutate]);

    useEffect(() => {
        if (!authLoading && !user) {
            router.push('/login');
        }
    }, [user, authLoading, router]);

    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    };

    const handleSeatClick = async (seat: SeatData) => {
        if (!user) {
            toast.error("Please login to book a seat");
            return;
        }

        // Block if locked by someone else
        if (seat.status === 'locked' && seat.lockedBy !== user.id) {
            toast.error("This seat is currently being booked by someone else.");
            return;
        }

        if (bookingMode === 'quick') {
            // Manual Quick Flow: Just highlight
            if (seat.status === 'booked') {
                toast.error("This seat is already booked for today.");
                return;
            }
            setSelectedSeat(seat.id === selectedSeat ? null : seat.id);
        } else {
            // Planned Flow: Highlight the seat. Booking happens via the confirmation bar.
            if (seat.status === 'booked') {
                toast.error("This seat is already booked for the selected time window.");
                return;
            }
            setSelectedSeat(seat.id === selectedSeat ? null : seat.id);
        }
    };

    const handleNext = async () => {
        if (!selectedSeat || !user) return;

        try {
            setActionLoading(selectedSeat);
            const res = await fetch('/api/seats', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    seatId: selectedSeat,
                    action: 'lock',
                    userId: user.id,
                    date: selectedDates[0]
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            toast.success("Seat locked for 5 minutes. Select your time!");
            setShowTimeModal(true);
            mutate();
        } catch (e: any) {
            toast.error(e.message);
        } finally {
            setActionLoading(null);
        }
    };

    const handleMultiDateBooking = async (dates: string[], startTime: string, endTime: string) => {
        if (!user) return;

        setPlannedStartTime(startTime);
        setPlannedEndTime(endTime);

        if (!selectedSeat) {
            // Planned Flow: Just set the active dates and switch mode
            setSelectedDates(dates);
            setBookingMode('planned');
            setShowModal(false);
            return;
        }

        // Multi-date booking for a specific seat
        setActionLoading(selectedSeat);
        setShowModal(false);

        try {
            const res = await fetch('/api/seats', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    seatId: selectedSeat,
                    action: 'book-multi',
                    userId: user.id,
                    dates,
                    startTime,
                    endTime
                }),
            });
            const data = await res.json();

            if (!res.ok) {
                if (data.conflicts && data.conflicts.length > 0) {
                    toast.error(data.conflicts.join('\n'), { duration: 5000 });
                } else {
                    throw new Error(data.error);
                }
                return;
            }

            toast.success(`Successfully booked ${data.success.length} date(s) from ${startTime} to ${endTime}!`);
            mutate();
        } catch (e: any) {
            toast.error(e.message);
        } finally {
            setActionLoading(null);
            setSelectedSeat(null);
        }
    };

    const handleConfirmBooking = () => {
        if (!myLockedSeat || !user) return;
        setShowTimeModal(true);
    };

    const handleFinalBookingWithTime = async (startTime: string, endTime: string) => {
        if (!myLockedSeat || !user) return;

        setShowTimeModal(false);
        setActionLoading(myLockedSeat.id);

        try {
            const res = await fetch('/api/seats', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    seatId: myLockedSeat.id,
                    action: 'book',
                    userId: user.id,
                    date: selectedDates[0],
                    startTime,
                    endTime
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            toast.success(`Seat ${myLockedSeat.id} booked from ${startTime} to ${endTime}!`);
            setSelectedSeat(null); // Clear selection state
            mutate();
        } catch (e: any) {
            toast.error(e.message);
        } finally {
            setActionLoading(null);
        }
    };

    const handleCancelLock = async () => {
        if (!myLockedSeat || !user) return;
        try {
            const res = await fetch('/api/seats', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ seatId: myLockedSeat.id, action: 'release', userId: user.id, date: selectedDates[0] }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            toast.info("Lock released.");
            mutate();
        } catch (e: any) {
            toast.error(e.message);
        }
    };

    const handleCancelBooking = async (seatId: number, date: string) => {
        if (!user) return;
        if (!confirm(`Cancel booking for ${date}?`)) return;
        try {
            const res = await fetch('/api/seats', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ seatId, action: 'cancel', userId: user.id, date }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);
            toast.success("Booking cancelled.");
            mutate();
        } catch (e: any) {
            toast.error(e.message);
        }
    };

    if (authLoading || (!user && typeof window !== 'undefined')) {
        return (
            <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 flex items-center justify-center text-white">
                <div className="flex flex-col items-center gap-4">
                    <div className="animate-spin w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full"></div>
                    <div className="text-white/40 text-sm font-mono uppercase tracking-[0.2em]">Verifying Session...</div>
                </div>
            </div>
        );
    }

    if (error) return (
        <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 flex items-center justify-center text-red-400 p-4 text-center">
            <div className="max-w-md">
                <div className="text-4xl mb-4">⚠️</div>
                <div className="text-xl font-bold text-white mb-2">Connection Issue</div>
                <div className="text-sm opacity-70 mb-6">{error.message}</div>
                <button
                    onClick={() => window.location.reload()}
                    className="px-6 py-2 bg-white/10 hover:bg-white/20 rounded-xl text-white transition-all"
                >
                    Try Refreshing
                </button>
            </div>
        </div>
    );

    if (!user) return null; // Final safety check

    const isSeatsValid = Array.isArray(seats);
    const availableCount = isSeatsValid ? seats.filter(s => s.status === 'available').length : 0;

    return (
        <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white pb-24">
            {/* Background */}
            <div className="fixed inset-0 overflow-hidden pointer-events-none opacity-30 z-0">
                <div className="absolute top-0 right-0 w-96 h-96 bg-emerald-500/20 rounded-full blur-3xl"></div>
                <div className="absolute bottom-0 left-0 w-96 h-96 bg-cyan-500/20 rounded-full blur-3xl"></div>
            </div>

            <div className="relative z-10 px-4 py-4 lg:py-6 space-y-4 lg:space-y-5 max-w-5xl mx-auto">
                {/* Header */}
                <div className="glass-panel rounded-2xl px-6 py-5 border border-white/10">
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                        {/* Logo & Brand */}
                        <div className="flex items-center gap-3">
                            <div className="relative">
                                <div className="absolute inset-0 bg-gradient-to-r from-emerald-400 to-cyan-500 rounded-xl blur-md opacity-50"></div>
                                <div className="relative w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center font-bold text-black text-xl shadow-lg">OS</div>
                            </div>
                            <div>
                                <h1 className="font-bold text-xl bg-gradient-to-r from-white to-white/70 bg-clip-text text-transparent">Office Space</h1>
                                <div className="flex items-center gap-2 mt-1">
                                    <div className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse shadow-lg shadow-green-500/50"></div>
                                    <span className="text-[10px] text-white/40 uppercase tracking-widest font-mono">Live Booking</span>
                                </div>
                            </div>
                        </div>

                        {/* Time & Date */}
                        <div className="flex flex-col items-center">
                            <div className="text-2xl font-bold font-mono tracking-wider bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">{currentTime || "--:--"}</div>
                            <div className="text-xs text-white/40 uppercase tracking-widest mt-0.5">{currentDate || "Loading..."}</div>
                        </div>

                        {/* User Actions */}
                        <div className="flex items-center gap-3 w-full md:w-auto">
                            {user ? (
                                <>
                                    <button onClick={() => setShowBookings(!showBookings)} className="flex-1 md:flex-none px-4 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 text-sm font-bold transition-all flex items-center justify-center gap-2">
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>
                                        <span>Bookings</span>
                                        {userBookings.length > 0 && <span className="bg-emerald-500 text-black text-xs font-bold px-2 py-0.5 rounded-full">{userBookings.length}</span>}
                                    </button>
                                    <div className="hidden md:flex flex-col items-end">
                                        <div className="text-sm font-bold text-white max-w-[150px] truncate">{user.name}</div>
                                        <div className="text-[10px] text-white/40 uppercase tracking-tighter">Office Member</div>
                                    </div>
                                    <button onClick={logout} className="w-10 h-10 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 flex items-center justify-center transition-all hover:scale-110">
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></svg>
                                    </button>
                                </>
                            ) : (
                                <div className="flex gap-2 w-full md:w-auto">
                                    <Link href="/login" className="flex-1 md:flex-none px-5 py-2 rounded-xl text-sm font-bold text-white/70 hover:text-white transition-colors text-center border border-white/10">Sign In</Link>
                                    <Link href="/signup" className="flex-1 md:flex-none px-6 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-white text-sm font-bold text-center shadow-lg">Get Started</Link>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Date Selection Modules */}
                <div className="flex flex-col md:flex-row gap-4">
                    {/* Navigation Tabs */}
                    <div className="flex-1 glass-panel rounded-2xl p-2 border border-white/10 flex items-center gap-1">
                        <button
                            onClick={() => {
                                const todayStr = new Date(new Date().getTime() + (new Date().getTimezoneOffset() * 60000) + (3600000 * 5.5)).toISOString().split('T')[0];
                                setSelectedDates([todayStr]);
                                setBookingMode('quick');
                                setSelectedSeat(null);
                            }}
                            className={`flex-1 py-3 px-4 rounded-xl text-sm font-bold transition-all ${selectedDates.length === 1 && selectedDates[0] === new Date(new Date().getTime() + (new Date().getTimezoneOffset() * 60000) + (3600000 * 5.5)).toISOString().split('T')[0] ? 'bg-emerald-500 text-black shadow-lg shadow-emerald-500/20' : 'text-white/40 hover:text-white hover:bg-white/5'}`}
                        >
                            Today
                        </button>
                        <button
                            onClick={() => {
                                const tom = new Date(new Date().getTime() + (new Date().getTimezoneOffset() * 60000) + (3600000 * 5.5));
                                tom.setDate(tom.getDate() + 1);
                                if (tom.getDay() === 6) tom.setDate(tom.getDate() + 2); // Skip Sat to Mon
                                if (tom.getDay() === 0) tom.setDate(tom.getDate() + 1); // Skip Sun to Mon
                                const tomStr = tom.toISOString().split('T')[0];
                                setSelectedDates([tomStr]);
                                setBookingMode('quick');
                                setSelectedSeat(null);
                            }}
                            className={`flex-1 py-3 px-4 rounded-xl text-sm font-bold transition-all ${selectedDates.length === 1 && selectedDates[0] !== new Date(new Date().getTime() + (new Date().getTimezoneOffset() * 60000) + (3600000 * 5.5)).toISOString().split('T')[0] ? 'bg-emerald-500 text-black shadow-lg shadow-emerald-500/20' : 'text-white/40 hover:text-white hover:bg-white/5'}`}
                        >
                            Tomorrow
                        </button>
                        <button
                            onClick={() => setShowModal(true)}
                            className={`flex-1 py-3 px-4 rounded-xl text-sm font-bold transition-all ${selectedDates.length > 1 ? 'bg-emerald-500 text-black shadow-lg shadow-emerald-500/20' : 'text-white/40 hover:text-white hover:bg-white/5'}`}
                        >
                            Calendar
                        </button>
                    </div>

                    {/* Quick Stats */}
                    <div className="glass-panel rounded-2xl px-6 py-2 md:py-0 border border-white/10 flex items-center justify-between gap-6">
                        <div className="flex flex-col justify-center">
                            <div className="text-[10px] text-white/40 uppercase tracking-widest font-bold">Available</div>
                            <div className="text-xl font-bold text-emerald-400">{availableCount} <span className="text-white/20 text-xs">/ 20</span></div>
                        </div>
                        <div className="w-16 h-1 w-24 bg-white/5 rounded-full overflow-hidden">
                            <div className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500" style={{ width: `${(availableCount / 20) * 100}%` }}></div>
                        </div>
                    </div>
                </div>

                {/* My Bookings */}
                {user && showBookings && userBookings.length > 0 && (
                    <div className="glass-panel rounded-2xl p-5 border border-emerald-500/20 animate-in slide-in-from-top-4 fade-in duration-300">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-lg font-bold text-emerald-400">My Bookings</h2>
                            <button onClick={() => setShowBookings(false)} className="text-white/40 hover:text-white transition-colors">
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                            {userBookings.sort((a, b) => a.date.localeCompare(b.date)).map((booking, idx) => (
                                <div key={idx} className="p-4 rounded-xl bg-white/5 border border-white/10 hover:border-emerald-500/30 transition-all">
                                    <div className="flex items-center justify-between mb-3">
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
                                                <span className="text-lg font-bold text-emerald-400">{booking.seatId}</span>
                                            </div>
                                            <div>
                                                <div className="text-sm font-bold text-white">Seat {booking.seatId}</div>
                                                <div className="text-xs text-white/50">{booking.time}</div>
                                            </div>
                                        </div>
                                        <button onClick={() => handleCancelBooking(booking.seatId, booking.date)} className="px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 text-xs font-bold transition-all">
                                            Cancel
                                        </button>
                                    </div>
                                    <div className="text-xs text-white/40 flex items-center gap-2">
                                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                                        {new Date(booking.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Workspace */}
                <div className="glass-panel rounded-2xl p-4 lg:p-5 border border-white/10">
                    <div className="mb-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 lg:gap-4">
                            <div>
                                <h2 className="text-base lg:text-lg font-bold text-white/80 mb-0.5">
                                    {bookingMode === 'planned' ? 'Planned Selection' : "Today's Bookings"}
                                </h2>
                                <p className="text-xs lg:text-sm text-white/40">
                                    {bookingMode === 'planned'
                                        ? `Showing availability for ${selectedDates.length} selected days (${plannedStartTime} - ${plannedEndTime}).`
                                        : 'Select a seat to book it for any date.'}
                                </p>
                            </div>
                            {bookingMode === 'planned' && (
                                <button
                                    onClick={() => {
                                        setBookingMode('quick');
                                        const today = new Date();
                                        const utc = today.getTime() + (today.getTimezoneOffset() * 60000);
                                        const istDate = new Date(utc + (3600000 * 5.5));
                                        setSelectedDates([istDate.toISOString().split('T')[0]]);
                                        setSelectedSeat(null);
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-red-400 text-[10px] font-bold uppercase tracking-widest transition-all w-fit"
                                >
                                    Clear Filter
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="space-y-4 lg:space-y-5">
                        {!isSeatsValid ? (
                            <div className="grid grid-cols-5 gap-3">
                                {Array.from({ length: 20 }).map((_, i) => (
                                    <div key={i} className="aspect-[4/5] rounded-xl bg-white/5 animate-pulse" />
                                ))}
                            </div>
                        ) : (
                            <>
                                {/* Row A */}
                                <div>
                                    <div className="text-xs text-white/30 uppercase tracking-wider mb-3 font-mono">Row A</div>
                                    <div className="grid grid-cols-5 gap-2 lg:gap-3">
                                        {seats.slice(0, 5).map(seat => (
                                            <Seat
                                                key={seat.id}
                                                {...seat}
                                                status={seat.status as any}
                                                bookedBy={seat.bookedBy}
                                                bookedUserName={seat.bookedUserName}
                                                lockedBy={seat.lockedBy}
                                                isMyLock={seat.lockedBy === user?.id}
                                                isSelected={selectedSeat === seat.id}
                                                disabled={actionLoading === seat.id}
                                                onToggle={() => handleSeatClick(seat as any)}
                                                startTime={seat.startTime}
                                                endTime={seat.endTime}
                                            />
                                        ))}
                                    </div>
                                </div>

                                {/* Row B */}
                                <div>
                                    <div className="text-xs text-white/30 uppercase tracking-wider mb-3 font-mono">Row B</div>
                                    <div className="grid grid-cols-5 gap-2 lg:gap-3">
                                        {seats.slice(5, 10).map(seat => (
                                            <Seat key={seat.id} {...seat} status={seat.status as any} bookedBy={seat.bookedBy} bookedUserName={seat.bookedUserName} lockedBy={seat.lockedBy} isMyLock={seat.lockedBy === user?.id} isSelected={selectedSeat === seat.id} disabled={actionLoading === seat.id} onToggle={() => handleSeatClick(seat as any)} startTime={seat.startTime} endTime={seat.endTime} />
                                        ))}
                                    </div>
                                </div>

                                {/* Aisle */}
                                <div className="flex items-center gap-3 py-2">
                                    <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent"></div>
                                    <span className="text-xs text-white/20 uppercase tracking-wider font-mono">Aisle</span>
                                    <div className="flex-1 h-px bg-gradient-to-r from-transparent via-white/10 to-transparent"></div>
                                </div>

                                {/* Row C */}
                                <div>
                                    <div className="text-xs text-white/30 uppercase tracking-wider mb-3 font-mono">Row C</div>
                                    <div className="grid grid-cols-5 gap-2 lg:gap-3">
                                        {seats.slice(10, 15).map(seat => (
                                            <Seat key={seat.id} {...seat} status={seat.status as any} bookedBy={seat.bookedBy} bookedUserName={seat.bookedUserName} lockedBy={seat.lockedBy} isMyLock={seat.lockedBy === user?.id} isSelected={selectedSeat === seat.id} disabled={actionLoading === seat.id} onToggle={() => handleSeatClick(seat as any)} startTime={seat.startTime} endTime={seat.endTime} />
                                        ))}
                                    </div>
                                </div>

                                {/* Row D */}
                                <div>
                                    <div className="text-xs text-white/30 uppercase tracking-wider mb-3 font-mono">Row D</div>
                                    <div className="grid grid-cols-5 gap-2 lg:gap-3">
                                        {seats.slice(15, 20).map(seat => (
                                            <Seat key={seat.id} {...seat} status={seat.status as any} bookedBy={seat.bookedBy} bookedUserName={seat.bookedUserName} lockedBy={seat.lockedBy} isMyLock={seat.lockedBy === user?.id} isSelected={selectedSeat === seat.id} disabled={actionLoading === seat.id} onToggle={() => handleSeatClick(seat as any)} startTime={seat.startTime} endTime={seat.endTime} />
                                        ))}
                                    </div>
                                </div>
                            </>
                        )}
                    </div>

                    {/* Legend */}
                    <div className="mt-4 lg:mt-5 pt-4 border-t border-white/10 flex flex-wrap justify-center gap-4 lg:gap-6 text-xs font-medium text-white/50 uppercase tracking-wider">
                        <div className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-lg shadow-emerald-500/50"></div>
                            Available
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-lg shadow-amber-500/50 animate-pulse"></div>
                            Locked
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-2.5 h-2.5 rounded-full bg-red-500/50"></div>
                            Booked
                        </div>
                    </div>
                </div>
            </div>

            {/* Confirmation/Next Bar */}
            {(myLockedSeat || selectedSeat) && (
                <div className="fixed bottom-0 left-0 right-0 p-4 z-50 bg-gradient-to-t from-slate-950 via-slate-950/95 to-transparent">
                    <div className="max-w-2xl mx-auto">
                        <div className="relative">
                            <div className="absolute inset-0 bg-gradient-to-r from-emerald-500 to-cyan-500 rounded-2xl blur-xl opacity-40"></div>
                            <div className="relative glass-panel px-5 py-4 rounded-2xl border border-emerald-500/30 shadow-2xl">
                                <div className="flex flex-col sm:flex-row items-center gap-4">
                                    <div className="flex-1 w-full sm:w-auto">
                                        <div className="text-xs text-emerald-400 uppercase tracking-wider font-bold mb-1">
                                            {myLockedSeat ? 'Confirm Booking' : (bookingMode === 'planned' ? 'Final Confirmation' : 'Selected Seat')}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                            <div className="text-xl font-bold text-white">Seat {myLockedSeat?.id || selectedSeat}</div>
                                            <span className="text-white/30">•</span>
                                            <span className="text-xs font-bold text-emerald-400">
                                                {bookingMode === 'quick' ? 'Today' : `${selectedDates.length} Days`}
                                            </span>
                                            <span className="text-white/30">•</span>
                                            <span className="text-[10px] text-white/50 uppercase tracking-tighter">
                                                {bookingMode === 'quick' ? (currentTime || '--:--') : `${plannedStartTime} - ${plannedEndTime}`}
                                            </span>
                                            {myLockedSeat && (
                                                <span className={`text-sm font-mono px-3 py-1 rounded-lg ml-auto sm:ml-0 ${timeLeft < 30 ? 'bg-red-500/20 text-red-400 animate-pulse' : 'bg-amber-500/20 text-amber-400'}`}>
                                                    {formatTime(timeLeft)}
                                                </span>
                                            )}
                                        </div>
                                        {bookingMode === 'planned' && (
                                            <div className="text-[9px] text-white/40 mt-1 truncate">
                                                {selectedDates.map(d => new Date(d).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })).join(', ')}
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex gap-2 w-full sm:w-auto">
                                        <button
                                            onClick={() => {
                                                if (myLockedSeat) handleCancelLock();
                                                else setSelectedSeat(null);
                                            }}
                                            className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/70 hover:text-white text-sm font-bold uppercase tracking-wide transition-all"
                                        >
                                            {myLockedSeat ? 'Cancel' : 'Clear'}
                                        </button>
                                        <button
                                            onClick={myLockedSeat ? handleConfirmBooking : (bookingMode === 'planned' ? () => handleMultiDateBooking(selectedDates, plannedStartTime, plannedEndTime) : handleNext)}
                                            disabled={!!actionLoading}
                                            className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-white font-bold text-sm uppercase tracking-wide shadow-lg shadow-emerald-500/30 hover:shadow-emerald-500/50 hover:scale-105 transition-all flex items-center justify-center gap-2"
                                        >
                                            {actionLoading === (myLockedSeat?.id || selectedSeat) && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>}
                                            {myLockedSeat ? 'Confirm' : (bookingMode === 'planned' ? 'Confirm Booking' : 'Next')}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {/* Multi-Date Booking Modal */}
            <BookingModal
                isOpen={showModal}
                onClose={() => {
                    setShowModal(false);
                    setSelectedSeat(null);
                }}
                onConfirm={handleMultiDateBooking}
                seatId={selectedSeat}
                initialDates={selectedDates}
            />

            {/* Time Selection Modal */}
            {selectedSeat && (
                <TimeSelectionModal
                    isOpen={showTimeModal}
                    onClose={() => setShowTimeModal(false)}
                    onConfirm={handleFinalBookingWithTime}
                    date={selectedDates[0]}
                    seatId={selectedSeat}
                />
            )}
        </main>
    );
}
