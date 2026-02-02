import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import * as XLSX from 'xlsx';

const dataFilePath = path.join(process.cwd(), 'data/seats.json');

export async function GET() {
    try {
        if (!fs.existsSync(dataFilePath)) {
            return NextResponse.json({ error: 'No data available' }, { status: 404 });
        }

        const fileData = fs.readFileSync(dataFilePath, 'utf8');
        const seats = JSON.parse(fileData);

        // Filter only booked seats
        const bookedSeats = seats.filter((s: any) => s.status === 'booked');

        if (bookedSeats.length === 0) {
            return NextResponse.json({ error: 'No bookings found' }, { status: 404 });
        }

        // Prepare data for Excel
        const excelData = bookedSeats.map((seat: any) => ({
            'Employee Name': seat.bookedUserName || 'Unknown',
            'Seat No': seat.id,
            'Booking Date': seat.bookedDate || 'N/A',
            'Booking Time': seat.bookedTime || 'N/A',
        }));

        // Create workbook and worksheet
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(excelData);

        // Add worksheet to workbook
        XLSX.utils.book_append_sheet(wb, ws, 'Bookings');

        // Generate buffer
        const excelBuffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

        // Return as downloadable file
        return new NextResponse(excelBuffer, {
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': `attachment; filename="seat-bookings-${new Date().toISOString().split('T')[0]}.xlsx"`,
            },
        });

    } catch (error) {
        console.error(error);
        return NextResponse.json({ error: 'Failed to generate report' }, { status: 500 });
    }
}
