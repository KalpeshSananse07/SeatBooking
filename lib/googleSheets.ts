import { google } from 'googleapis';
import path from 'path';
import fs from 'fs';

const CREDENTIALS_PATH = path.join(process.cwd(), 'credentials/google-sheets-credentials.json');

async function getGoogleSheetsClient() {
    try {
        let credentials;
        const envCredentials = process.env.GOOGLE_SERVICE_ACCOUNT_CREDENTIALS;

        if (envCredentials) {
            console.log('[Sheets] Using credentials from environment variable GOOGLE_SERVICE_ACCOUNT_CREDENTIALS');
            credentials = JSON.parse(envCredentials);
        } else if (fs.existsSync(CREDENTIALS_PATH)) {
            console.log(`[Sheets] Using credentials from local file: ${CREDENTIALS_PATH}`);
            credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf8'));
        } else {
            console.warn('[Sheets] No credentials found (env or file).');
            return null;
        }

        // Fix for Vercel mangled private keys
        if (credentials.private_key) {
            credentials.private_key = credentials.private_key.replace(/\\n/g, '\n');
        }

        const auth = new google.auth.GoogleAuth({
            credentials,
            scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        });

        const sheets = google.sheets({ version: 'v4', auth });
        console.log('[Sheets] Client initialized successfully');
        return sheets;
    } catch (error) {
        console.error('[Sheets] Client initialization failed:', error);
        return null;
    }
}

export async function initializeSheet() {
    try {
        const sheets = await getGoogleSheetsClient();
        if (!sheets) return;

        const spreadsheetId = process.env.GOOGLE_SHEET_ID?.trim();
        if (!spreadsheetId) {
            console.warn('GOOGLE_SHEET_ID not set in environment variables.');
            return;
        }

        // Check if sheet has headers
        const response = await sheets.spreadsheets.values.get({
            spreadsheetId,
            range: 'Sheet1!A1:D1',
        });

        if (!response.data.values || response.data.values.length === 0) {
            // Add headers
            await sheets.spreadsheets.values.update({
                spreadsheetId,
                range: 'Sheet1!A1:D1',
                valueInputOption: 'RAW',
                requestBody: {
                    values: [['Employee Name', 'Seat No', 'Booking Date', 'Duration (From-To)']],
                },
            });
            console.log('Initialized Google Sheet with headers.');
        }
    } catch (error) {
        console.error('Error initializing Google Sheet:', error);
    }
}

export async function appendBooking(employeeName: string, seatNo: number, bookingDate: string, duration: string) {
    return appendBookings([{ employeeName, seatNo, bookingDate, duration }]);
}

export async function appendBookings(bookings: { employeeName: string, seatNo: number, bookingDate: string, duration: string }[]) {
    if (bookings.length === 0) return;

    try {
        const sheets = await getGoogleSheetsClient();
        if (!sheets) return;

        const spreadsheetId = process.env.GOOGLE_SHEET_ID?.trim();
        if (!spreadsheetId) {
            console.warn('GOOGLE_SHEET_ID not set in environment variables.');
            return;
        }

        const values = bookings.map(b => [b.employeeName, b.seatNo, b.bookingDate, b.duration]);

        await sheets.spreadsheets.values.append({
            spreadsheetId,
            range: 'Sheet1!A:D',
            valueInputOption: 'RAW',
            requestBody: {
                values,
            },
        });

        console.log(`Logged ${bookings.length} bookings to Google Sheets.`);
    } catch (error) {
        console.error('Error appending to Google Sheet:', error);
    }
}

export async function removeBooking(seatNo: number, bookingDate: string) {
    try {
        const sheets = await getGoogleSheetsClient();
        if (!sheets) return;

        const spreadsheetId = process.env.GOOGLE_SHEET_ID?.trim();
        if (!spreadsheetId) {
            console.warn('GOOGLE_SHEET_ID not set in environment variables.');
            return;
        }

        // Get all values to find the row
        const response = await sheets.spreadsheets.values.get({
            spreadsheetId,
            range: 'Sheet1!A:D',
        });

        const rows = response.data.values;
        if (!rows || rows.length === 0) return;

        // Find the row index with matching seat (B) AND date (C)
        const rowIndex = rows.findIndex((row, index) => {
            if (index === 0) return false; // Skip header
            const rowSeat = row[1] ? parseInt(row[1].toString()) : null;
            const rowDate = row[2] ? row[2].toString().trim() : null;
            return rowSeat === seatNo && rowDate === bookingDate;
        });

        if (rowIndex === -1) {
            console.log(`Booking for seat ${seatNo} on ${bookingDate} not found in Google Sheet`);
            return;
        }

        const sheetRowNumber = rowIndex + 1;

        await sheets.spreadsheets.batchUpdate({
            spreadsheetId,
            requestBody: {
                requests: [
                    {
                        deleteDimension: {
                            range: {
                                sheetId: 0, // First sheet
                                dimension: 'ROWS',
                                startIndex: rowIndex, // 0-based
                                endIndex: rowIndex + 1, // exclusive
                            },
                        },
                    },
                ],
            },
        });

        console.log(`Removed seat ${seatNo} from Google Sheets (row ${sheetRowNumber})`);
    } catch (error) {
        console.error('Error removing from Google Sheet:', error);
    }
}
