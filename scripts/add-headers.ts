import { google } from 'googleapis';
import path from 'path';
import fs from 'fs';

const CREDENTIALS_PATH = path.join(process.cwd(), 'credentials/google-sheets-credentials.json');
const SHEET_ID = '1rWvCi7Yo9U8TiVzkortfNqfPQirwZ84I8Wob4IPEIc4';

async function addHeaders() {
    try {
        console.log('Reading credentials...');
        const credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf8'));

        console.log('Authenticating...');
        const auth = new google.auth.GoogleAuth({
            credentials,
            scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        });

        const sheets = google.sheets({ version: 'v4', auth });

        console.log('Getting sheet info...');
        const sheetInfo = await sheets.spreadsheets.get({
            spreadsheetId: SHEET_ID,
        });

        console.log('Sheet tabs:', sheetInfo.data.sheets?.map(s => s.properties?.title));

        console.log('Adding headers to first sheet...');
        await sheets.spreadsheets.values.update({
            spreadsheetId: SHEET_ID,
            range: 'A1:D1',
            valueInputOption: 'RAW',
            requestBody: {
                values: [['Employee Name', 'Seat No', 'Booking Date', 'Booking Time']],
            },
        });

        console.log('✅ Headers added successfully!');
    } catch (error) {
        console.error('❌ Error:', error);
    }
}

addHeaders();
