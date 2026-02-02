import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { appendBookings, removeBooking } from '@/lib/googleSheets';

const TOTAL_SEATS = 20;

function getISTTime() {
    return new Date(new Date().getTime() + (new Date().getTimezoneOffset() * 60000) + (3600000 * 5.5))
        .toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function timeToMinutes(timeStr: string) {
    if (!timeStr) return 0;
    const [time, period] = timeStr.split(' ');
    let [hours, minutes] = time.split(':').map(Number);
    if (period.toLowerCase() === 'pm' && hours !== 12) hours += 12;
    if (period.toLowerCase() === 'am' && hours === 12) hours = 0;
    return hours * 60 + minutes;
}

function checkTimingConflict(start1: string, end1: string, start2: string, end2: string) {
    const s1 = timeToMinutes(start1);
    const e1 = timeToMinutes(end1);
    const s2 = timeToMinutes(start2);
    const e2 = timeToMinutes(end2);
    return s1 < e2 && s2 < e1;
}

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const datesParam = searchParams.get('dates');
        const userId = searchParams.get('userId');
        const startTime = searchParams.get('startTime');
        const endTime = searchParams.get('endTime');

        const getISTDate = () => {
            return new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Asia/Kolkata',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit'
            }).format(new Date());
        };

        const targetDates = datesParam ? datesParam.split(',') : [getISTDate()];

        // Fetch bookings for the given dates from Supabase
        // We only care about confirmed bookings OR locks that haven't expired yet
        const { data: bookings, error } = await supabase
            .from('bookings')
            .select('*')
            .in('date', targetDates)
            .or(`status.eq.booked,expires_at.gt.${new Date().toISOString()}`);

        if (error) {
            console.warn('Database error fetching bookings:', error);
        }

        const safeBookings = bookings || [];

        // Map bookings to seats
        const seats = Array.from({ length: TOTAL_SEATS }, (_, i) => {
            const seatId = i + 1;
            const seatBookings = safeBookings.filter(b => b.seat_id === seatId);

            // Seat status logic
            let status: 'available' | 'booked' | 'locked' = 'available';
            let activeBooking = null;

            // 1. Check for hard bookings (confirmed)
            const confirmedBooking = seatBookings.find(b => b.status === 'booked' && (
                !startTime || !endTime || checkTimingConflict(startTime, endTime, b.start_time, b.end_time)
            ));

            if (confirmedBooking) {
                status = 'booked';
                activeBooking = confirmedBooking;
            } else {
                // 2. Check for active locks
                const activeLock = seatBookings.find(b => b.status === 'locked' && new Date(b.expires_at) > new Date());
                if (activeLock) {
                    status = 'locked';
                    activeBooking = activeLock;
                }
            }

            return {
                id: seatId,
                status,
                bookedBy: status === 'booked' ? activeBooking?.user_id : null,
                bookedUserName: status === 'booked' ? activeBooking?.user_name : null,
                startTime: activeBooking?.start_time || null,
                endTime: activeBooking?.end_time || null,
                lockedBy: status === 'locked' ? activeBooking?.user_id : null,
                lockExpiresAt: status === 'locked' ? new Date(activeBooking?.expires_at).getTime() : null,
                bookings: seatBookings.map(b => ({
                    userId: b.user_id,
                    userName: b.user_name,
                    date: b.date,
                    startTime: b.start_time,
                    endTime: b.end_time
                }))
            };
        });

        // Filter bookings for the logged-in user (for the "My Bookings" tab)
        const userBookings = userId
            ? safeBookings.filter(b => b.user_id === userId && b.status === 'booked').map(b => ({
                seatId: b.seat_id,
                userId: b.user_id,
                userName: b.user_name,
                date: b.date,
                time: b.start_time
            }))
            : [];

        return NextResponse.json({ seats, userBookings });
    } catch (e: any) {
        console.error('GET seats error:', e);
        return NextResponse.json({ message: 'Failed to fetch seats' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { action, seatId, userId, userName, date, dates, startTime, endTime } = body;

        // --- QUICK PATH: LOCK ---
        if (action === 'lock') {
            // Check if seat is already booked/locked for this date
            const { data: existing } = await supabase
                .from('bookings')
                .select('*')
                .eq('seat_id', seatId)
                .eq('date', date)
                .or(`status.eq.booked,expires_at.gt.${new Date().toISOString()}`)
                .limit(1);

            if (existing && existing.length > 0) {
                return NextResponse.json({ error: 'Seat is already taken' }, { status: 400 });
            }

            // --- CONSTRAINT: One seat per person per day ---
            const { data: userExisting } = await supabase
                .from('bookings')
                .select('seat_id')
                .eq('user_id', userId)
                .eq('date', date)
                .or(`status.eq.booked,expires_at.gt.${new Date().toISOString()}`)
                .limit(1);

            if (userExisting && userExisting.length > 0) {
                return NextResponse.json({ error: 'You already have a seat booked/locked for this date' }, { status: 400 });
            }

            const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
            const { error } = await supabase
                .from('bookings')
                .insert([{
                    seat_id: seatId,
                    user_id: userId,
                    user_name: userName || 'Unknown',
                    date: date,
                    status: 'locked',
                    expires_at: expiresAt,
                    start_time: '09:00 AM', // Defaults
                    end_time: '06:00 PM'
                }]);

            if (error) throw error;
            return NextResponse.json({ message: 'Seat locked' });
        }

        // --- QUICK PATH: CONFIRM BOOKING ---
        if (action === 'book') {
            const { error } = await supabase
                .from('bookings')
                .update({
                    status: 'booked',
                    expires_at: null,
                    start_time: startTime,
                    end_time: endTime
                })
                .eq('seat_id', seatId)
                .eq('user_id', userId)
                .eq('date', date)
                .eq('status', 'locked');

            if (error) throw error;

            // Log to Google Sheets
            try {
                console.log(`[Sheets] Attempting to log booking for ${userName} (Seat ${seatId}, Date ${date})`);
                await appendBookings([{
                    employeeName: userName || 'Unknown',
                    seatNo: seatId,
                    bookingDate: date,
                    duration: `${startTime} - ${endTime}`
                }]);
                console.log(`[Sheets] Successfully logged booking for ${userName}`);
            } catch (err) {
                console.error('[Sheets] Sheet logging failed:', err);
            }

            return NextResponse.json({ message: 'Booking confirmed' });
        }

        // --- PLANNED PATH: MULTI-DATE ---
        if (action === 'book-multi') {
            const targetDates = dates || [date];
            const { data: conflicts } = await supabase
                .from('bookings')
                .select('date')
                .eq('seat_id', seatId)
                .in('date', targetDates)
                .or(`status.eq.booked,expires_at.gt.${new Date().toISOString()}`);

            if (conflicts && conflicts.length > 0) {
                const conflictDates = conflicts.map(c => c.date).join(', ');
                return NextResponse.json({ error: `Seat conflict on: ${conflictDates}` }, { status: 400 });
            }

            // --- CONSTRAINT: One seat per person per day ---
            const { data: userExistingMulti } = await supabase
                .from('bookings')
                .select('date')
                .eq('user_id', userId)
                .in('date', targetDates)
                .or(`status.eq.booked,expires_at.gt.${new Date().toISOString()}`);

            if (userExistingMulti && userExistingMulti.length > 0) {
                const existingDates = userExistingMulti.map(u => u.date).join(', ');
                return NextResponse.json({ error: `You already have bookings/locks on: ${existingDates}` }, { status: 400 });
            }

            const newBookings = targetDates.map((d: string) => ({
                seat_id: seatId,
                user_id: userId,
                user_name: userName || 'Unknown',
                date: d,
                status: 'booked',
                start_time: startTime,
                end_time: endTime
            }));

            const { error: insertError } = await supabase
                .from('bookings')
                .insert(newBookings);

            if (insertError) throw insertError;

            // Log to Google Sheets
            try {
                const bookingsToLog = targetDates.map((targetDate: string) => ({
                    employeeName: userName || 'Unknown',
                    seatNo: seatId,
                    bookingDate: targetDate,
                    duration: `${startTime} - ${endTime}`
                }));

                console.log(`[Sheets] Attempting multi-log for ${userName} (${targetDates.length} dates)`);
                await appendBookings(bookingsToLog);
                console.log(`[Sheets] Successfully logged multi-booking for ${userName}`);
            } catch (err) {
                console.error('[Sheets] Multi-date sheet logging failed:', err);
            }

            return NextResponse.json({ message: 'Bookings successful', success: targetDates });
        }

        // --- CANCEL / RELEASE ---
        if (action === 'release' || action === 'cancel') {
            const { error } = await supabase
                .from('bookings')
                .delete()
                .eq('seat_id', seatId)
                .eq('date', date)
                .eq('user_id', userId);

            if (error) throw error;

            // Sync with Google Sheets
            try {
                console.log(`[Sheets] Attempting to removal booking for seat ${seatId} on ${date}`);
                await removeBooking(seatId, date);
                console.log(`[Sheets] Successfully removed booking from sheet`);
            } catch (err) {
                console.error('[Sheets] Sheet removal failed:', err);
            }

            return NextResponse.json({ message: 'Action successful' });
        }

        return NextResponse.json({ message: 'Invalid action' }, { status: 400 });
    } catch (e: any) {
        console.error('POST seats error:', e);
        return NextResponse.json({ message: e.message || 'Internal server error' }, { status: 500 });
    }
}
