const { google } = require('googleapis');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: '.env.local' });

const CREDENTIALS_PATH = path.join(process.cwd(), 'credentials/google-sheets-credentials.json');

async function testConnection() {
    console.log('🧪 Starting Google Sheets connection test...');

    try {
        let credentials;
        const envCredentials = process.env.GOOGLE_SERVICE_ACCOUNT_CREDENTIALS;

        if (envCredentials) {
            console.log('✅ Found GOOGLE_SERVICE_ACCOUNT_CREDENTIALS in env.');
            credentials = JSON.parse(envCredentials);
        } else if (fs.existsSync(CREDENTIALS_PATH)) {
            console.log(`✅ Found credentials file: ${CREDENTIALS_PATH}`);
            credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf8'));
        } else {
            console.error('❌ No credentials found!');
            return;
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
        const spreadsheetId = process.env.GOOGLE_SHEET_ID;

        if (!spreadsheetId) {
            console.error('❌ GOOGLE_SHEET_ID is missing in .env.local');
            return;
        }

        console.log(`📊 Attempting to read sheet: ${spreadsheetId}`);

        const response = await sheets.spreadsheets.get({
            spreadsheetId,
        });

        console.log(`✅ Success! Spreadsheet title: ${response.data.properties.title}`);
        console.log('📝 Accessible sheets:', response.data.sheets.map(s => s.properties.title).join(', '));

    } catch (error) {
        console.error('❌ Connection failed:');
        console.error(error.message);
        if (error.response) console.error(error.response.data);
    }
}

testConnection();
