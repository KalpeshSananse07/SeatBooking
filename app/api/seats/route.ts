import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { appendBookings } from '@/lib/googleSheets';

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

        const targetDates = datesParam ? datesParam.split(',') : [new Date().toISOString().split('T')[0]];

        // Fetch bookings for the given dates from Supabase
        const { data: bookings, error } = await supabase
            .from('bookings')
            .select('*')
            .in('date', targetDates);

        if (error) {
            console.warn('Database error fetching bookings:', error);
        }

        const safeBookings = bookings || [];

        // Map bookings to seats
        const seats = Array.from({ length: TOTAL_SEATS }, (_, i) => {
            const seatId = i + 1;
            const seatBookings = safeBookings.filter(b => b.seat_id === seatId);

            // Check for conflict if time range is provided (Planned Path)
            let isBooked = false;
            let activeBooking = null;

            if (startTime && endTime) {
                activeBooking = seatBookings.find(b => checkTimingConflict(startTime, endTime, b.start_time, b.end_time));
                isBooked = !!activeBooking;
            } else {
                // Quick Path (Today/Tomorrow): Any booking on that day makes it "booked"
                activeBooking = seatBookings[0];
                isBooked = seatBookings.length > 0;
            }

            return {
                id: seatId,
                status: isBooked ? 'booked' : 'available',
                bookedBy: activeBooking?.user_id || null,
                bookedUserName: activeBooking?.user_name || null,
                startTime: activeBooking?.start_time || null,
                endTime: activeBooking?.end_time || null,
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
            ? safeBookings.filter(b => b.user_id === userId).map(b => ({
                seatId: b.seat_id,
                userId: b.user_id,
                userName: b.user_name,
                date: b.date,
                time: b.start_time // Label as "time" for the frontend map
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

        if (action === 'book-multi') {
            const targetDates = dates || [date];

            // Fetch potential conflicts for these seats and dates
            const { data: existingBookings, error: fetchError } = await supabase
                .from('bookings')
                .select('*')
                .eq('seat_id', seatId)
                .in('date', targetDates);

            if (fetchError) throw fetchError;

            // Check for overlaps
            for (const targetDate of targetDates) {
                const dayBookings = existingBookings.filter(b => b.date === targetDate);
                const hasConflict = dayBookings.some(b => checkTimingConflict(startTime, endTime, b.start_time, b.end_time));

                if (hasConflict) {
                    return NextResponse.json({ message: `Conflict on ${targetDate}` }, { status: 400 });
                }
            }

            // Insert bookings into Supabase
            const newBookings = targetDates.map((d: string) => ({
                seat_id: seatId,
                user_id: userId,
                user_name: userName,
                date: d,
                start_time: startTime,
                end_time: endTime
            }));

            const { error: insertError } = await supabase
                .from('bookings')
                .insert(newBookings);

            if (insertError) throw insertError;

            // Log to Google Sheets
            const bookingsToLog = targetDates.map((targetDate: string) => ({
                employeeName: userName || 'Unknown',
                seatNo: seatId,
                bookingDate: targetDate,
                duration: `${startTime} - ${endTime}`
            }));

            appendBookings(bookingsToLog).catch(err => console.error('Sheet logging failed:', err));

            return NextResponse.json({ message: 'Bookings successful' });
        }

        if (action === 'cancel-lock') {
            // Delete the booking from Supabase
            const { error } = await supabase
                .from('bookings')
                .delete()
                .eq('seat_id', seatId)
                .eq('date', date)
                .eq('user_id', userId);

            if (error) throw error;
            return NextResponse.json({ message: 'Booking cancelled' });
        }

        return NextResponse.json({ message: 'Invalid action' }, { status: 400 });
    } catch (e: any) {
        console.error('POST seats error:', e);
        return NextResponse.json({ message: e.message || 'Internal server error' }, { status: 500 });
    }
}
