import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { appendBooking, appendBookings, removeBooking } from '@/lib/googleSheets';

const dataFilePath = path.join(process.cwd(), 'data/seats.json');
const usersFilePath = path.join(process.cwd(), 'data/users.json');

interface Booking {
    userId: string;
    userName: string;
    date: string; // YYYY-MM-DD
    time: string; // HH:MM AM/PM (Creation time)
    startTime?: string; // HH:MM AM/PM
    endTime?: string; // HH:MM AM/PM
    lockedUntil?: number; // timestamp
}

interface Seat {
    id: number;
    bookings: Booking[];
}

function getSeats(): Seat[] {
    if (!fs.existsSync(dataFilePath)) return [];
    try {
        const fileData = fs.readFileSync(dataFilePath, 'utf8');
        return JSON.parse(fileData);
    } catch (e) {
        return [];
    }
}

function saveSeats(seats: Seat[]) {
    fs.writeFileSync(dataFilePath, JSON.stringify(seats, null, 2));
}

function getUserName(userId: string): string | null {
    if (!fs.existsSync(usersFilePath)) return null;
    try {
        const fileData = fs.readFileSync(usersFilePath, 'utf8');
        const users = JSON.parse(fileData);
        const user = users.find((u: any) => u.id === userId);
        return user ? user.name : null;
    } catch (e) {
        return null;
    }
}

function getISTDate() {
    const d = new Date();
    const utc = d.getTime() + (d.getTimezoneOffset() * 60000);
    const nd = new Date(utc + (3600000 * 5.5));
    return nd.toISOString().split('T')[0]; // YYYY-MM-DD
}

function getISTTime() {
    const d = new Date();
    const utc = d.getTime() + (d.getTimezoneOffset() * 60000);
    const nd = new Date(utc + (3600000 * 5.5));
    return nd.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

// Converts "HH:MM AM/PM" to minutes from midnight
function parseTime(timeStr: string): number {
    const [time, modifier] = timeStr.split(' ');
    let [hours, minutes] = time.split(':').map(Number);
    if (modifier === 'PM' && hours < 12) hours += 12;
    if (modifier === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
}

function doRangesOverlap(s1: string, e1: string, s2: string, e2: string): boolean {
    const start1 = parseTime(s1);
    const end1 = parseTime(e1);
    const start2 = parseTime(s2);
    const end2 = parseTime(e2);
    return Math.max(start1, start2) < Math.min(end1, end2);
}

// Clean up expired locks
function cleanupExpiredLocks(seats: Seat[]) {
    const now = Date.now();
    let changed = false;

    seats.forEach(seat => {
        const initialLength = seat.bookings.length;
        seat.bookings = seat.bookings.filter(booking => {
            if (booking.lockedUntil && booking.lockedUntil < now) {
                return false; // Remove expired locks
            }
            return true;
        });
        if (seat.bookings.length !== initialLength) {
            changed = true;
        }
    });

    return changed;
}

export async function GET(request: Request) {
    const { searchParams } = new URL(request.url);
    const date = searchParams.get('date');
    const userId = searchParams.get('userId');
    const seatId = searchParams.get('seatId');
    const startTime = searchParams.get('startTime');
    const endTime = searchParams.get('endTime');

    try {
        const seats = getSeats();
        cleanupExpiredLocks(seats);

        // Multiple dates support
        const datesParam = searchParams.get('dates');
        const targetDates = datesParam ? datesParam.split(',') : [date || getISTDate()];

        // If seatId is provided, return bookings for requested dates
        if (seatId) {
            const seat = seats.find(s => s.id === parseInt(seatId));
            if (!seat) return NextResponse.json({ error: 'Seat not found' }, { status: 404 });

            const activeBookings = seat.bookings.filter(b =>
                targetDates.includes(b.date) && (!b.lockedUntil || b.lockedUntil > Date.now())
            );

            return NextResponse.json({
                seatId: seat.id,
                bookings: activeBookings
            });
        }

        const response = seats.map((seat: Seat) => {
            // A seat is available only if it's free on ALL target dates for the requested time range
            const relevantBookings = seat.bookings.filter(b => {
                const dateMatch = targetDates.includes(b.date);
                if (!dateMatch) return false;

                // If startTime/endTime provided, filter by range overlap
                if (startTime && endTime && b.startTime && b.endTime) {
                    return doRangesOverlap(startTime, endTime, b.startTime, b.endTime);
                }
                // If it's a lock, it blocks the whole day for now (simplicity) OR we can make locks time-aware too
                return true;
            });

            const activeBookings = relevantBookings.filter(b => !b.lockedUntil || b.lockedUntil > Date.now());

            const isBooked = activeBookings.some(b => !b.lockedUntil);
            const isLocked = activeBookings.some(b => b.lockedUntil && b.lockedUntil > Date.now());

            const mainBooking = activeBookings[0];

            return {
                id: seat.id,
                dates: targetDates,
                status: activeBookings.length > 0 ? (isLocked ? 'locked' : 'booked') : 'available',
                bookedBy: isBooked ? activeBookings.find(b => !b.lockedUntil)?.userId : null,
                isAvailable: activeBookings.length === 0,
                bookedUserName: mainBooking?.userName,
                startTime: mainBooking?.startTime,
                endTime: mainBooking?.endTime,
                lockedBy: isLocked ? activeBookings.find(b => b.lockedUntil)?.userId : null,
                lockExpiresAt: isLocked ? activeBookings.find(b => b.lockedUntil)?.lockedUntil : null
            };
        });

        if (userId) {
            const userBookings = seats.flatMap(s =>
                s.bookings
                    .filter(b => b.userId === userId && (!b.lockedUntil || b.lockedUntil > Date.now()))
                    .map(b => ({
                        seatId: s.id,
                        userId: b.userId,
                        userName: b.userName,
                        date: b.date,
                        time: b.time,
                        isLocked: !!b.lockedUntil
                    }))
            );
            return NextResponse.json({ seats: response, userBookings });
        }

        return NextResponse.json(response);
    } catch (error) {
        console.error(error);
        return NextResponse.json({ error: 'Failed to fetch seats' }, { status: 500 });
    }
}

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { seatId, action, userId, date: requestDate, dates } = body;

        if (!seatId || !action || !userId) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        const seats = getSeats();
        cleanupExpiredLocks(seats);

        const seat = seats.find((s: Seat) => s.id === seatId);
        if (!seat) {
            return NextResponse.json({ error: 'Seat not found' }, { status: 404 });
        }

        const date = requestDate || getISTDate();
        const now = Date.now();

        // Handle multi-date booking
        if (action === 'book-multi' && dates && Array.isArray(dates)) {
            const { startTime, endTime } = body;
            const userName = getUserName(userId);
            const conflicts: string[] = [];
            const success: string[] = [];

            // First, check for conflicts on all dates
            for (const targetDate of dates) {
                // Check if this seat is already booked on this date with an overlapping time
                const conflictingBooking = seat.bookings.find((b: Booking) => {
                    if (b.date !== targetDate) return false;
                    if (b.lockedUntil && b.lockedUntil < now) return false;

                    // If either is missing time range (legacy or lock), it's a conflict for the whole day
                    if (!b.startTime || !b.endTime || !startTime || !endTime) return true;

                    return doRangesOverlap(startTime, endTime, b.startTime, b.endTime);
                });

                if (conflictingBooking) {
                    if (conflictingBooking.userId === userId) {
                        conflicts.push(`${targetDate}: You already have a booking that overlaps with this time`);
                    } else {
                        conflicts.push(`${targetDate}: Overlaps with ${conflictingBooking.userName}'s booking (${conflictingBooking.startTime} - ${conflictingBooking.endTime})`);
                    }
                    continue;
                }

                // Check if user has booked ANY other seat on this date with an overlapping time
                const userConflictingSeat = seats.find((s: any) =>
                    s.bookings.find((b: Booking) => {
                        if (b.userId !== userId || b.date !== targetDate) return false;
                        if (b.lockedUntil && b.lockedUntil < now) return false;
                        if (!b.startTime || !b.endTime || !startTime || !endTime) return true;
                        return doRangesOverlap(startTime, endTime, b.startTime, b.endTime);
                    })
                );

                if (userConflictingSeat) {
                    conflicts.push(`${targetDate}: You already booked seat ${userConflictingSeat.id} for an overlapping time`);
                    continue;
                }
            }

            // If there are conflicts, return them
            if (conflicts.length > 0) {
                return NextResponse.json({
                    error: 'Some dates have conflicts',
                    conflicts,
                    success: []
                }, { status: 409 });
            }

            // No conflicts - book all dates
            const currentTime = getISTTime();
            const bookingsToLog = [];

            for (const targetDate of dates) {
                seat.bookings.push({
                    userId,
                    userName: userName || 'Unknown',
                    date: targetDate,
                    time: currentTime,
                    startTime,
                    endTime
                });
                success.push(targetDate);

                bookingsToLog.push({
                    employeeName: userName || 'Unknown',
                    seatNo: seat.id,
                    bookingDate: targetDate,
                    duration: `${startTime} - ${endTime}`
                });
            }

            saveSeats(seats);

            // Log all bookings in one single batch request
            if (bookingsToLog.length > 0) {
                await appendBookings(bookingsToLog);
            }

            return NextResponse.json({
                message: `Successfully booked ${success.length} dates from ${startTime} to ${endTime}`,
                success,
                conflicts: []
            });
        }
        else if (action === 'lock') {
            // Check if seat is already booked or locked for this date
            const existingBooking = seat.bookings.find(b => b.date === date);
            if (existingBooking) {
                return NextResponse.json({ error: 'Seat is not available for this date' }, { status: 409 });
            }

            // Check if user already has a booking for this date
            const userHasBooking = seats.some(s =>
                s.bookings.some(b => b.userId === userId && b.date === date && !b.lockedUntil)
            );
            if (userHasBooking) {
                return NextResponse.json({ error: 'You already have a seat booked for this date' }, { status: 403 });
            }

            // Check if user has another lock
            const userHasLock = seats.some(s =>
                s.bookings.some(b => b.userId === userId && b.date === date && b.lockedUntil)
            );
            if (userHasLock) {
                return NextResponse.json({ error: 'You already have a seat locked. Please confirm or cancel it first.' }, { status: 403 });
            }

            const userName = getUserName(userId);

            // Add lock
            seat.bookings.push({
                userId,
                userName: userName || 'Unknown',
                date,
                time: getISTTime(),
                lockedUntil: now + 300000, // 5 minutes (user request)
            });
        }
        else if (action === 'book') {
            const { startTime, endTime } = body;
            const lockIndex = seat.bookings.findIndex(
                b => b.userId === userId && b.date === date && b.lockedUntil
            );

            if (lockIndex === -1) {
                return NextResponse.json({ error: 'No lock found for this seat' }, { status: 404 });
            }

            const booking = seat.bookings[lockIndex];
            delete booking.lockedUntil; // Convert lock to booking
            booking.time = getISTTime(); // Creation time
            booking.startTime = startTime;
            booking.endTime = endTime;

            // Log to Google Sheets
            appendBooking(booking.userName, seatId, booking.date, `${startTime} - ${endTime}`).catch(err => {
                console.error('Failed to log to Google Sheets:', err);
            });
        }
        else if (action === 'release') {
            const lockIndex = seat.bookings.findIndex(
                b => b.userId === userId && b.date === date && b.lockedUntil
            );

            if (lockIndex === -1) {
                return NextResponse.json({ error: 'No lock found' }, { status: 404 });
            }

            seat.bookings.splice(lockIndex, 1);
        }
        else if (action === 'cancel') {
            const bookingIndex = seat.bookings.findIndex(
                b => b.userId === userId && b.date === date && !b.lockedUntil
            );

            if (bookingIndex === -1) {
                return NextResponse.json({ error: 'No booking found' }, { status: 404 });
            }

            seat.bookings.splice(bookingIndex, 1);

            // Remove from Google Sheets
            removeBooking(seatId).catch(err => {
                console.error('Failed to remove from Google Sheets:', err);
            });
        }

        saveSeats(seats);
        return NextResponse.json({ success: true });

    } catch (error) {
        console.error(error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
