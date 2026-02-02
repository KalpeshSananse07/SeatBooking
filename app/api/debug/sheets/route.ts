import { NextResponse } from 'next/server';
import { google } from 'googleapis';
import fs from 'fs';
import path from 'path';

export async function GET() {
    console.log('🧪 Starting Google Sheets diagnostic API...');
    const details: any = {
        env: {
            GOOGLE_SHEET_ID: !!process.env.GOOGLE_SHEET_ID,
            GOOGLE_SERVICE_ACCOUNT_CREDENTIALS: !!process.env.GOOGLE_SERVICE_ACCOUNT_CREDENTIALS,
        },
        foundGoogleVars: Object.keys(process.env).filter(k => k.startsWith('GOOGLE')),
        checks: []
    };

    try {
        const CREDENTIALS_PATH = path.join(process.cwd(), 'credentials/google-sheets-credentials.json');
        let credentials;
        const envCredentials = process.env.GOOGLE_SERVICE_ACCOUNT_CREDENTIALS;

        if (envCredentials) {
            details.checks.push('Found credentials in environment variable');
            credentials = JSON.parse(envCredentials);
        } else if (fs.existsSync(CREDENTIALS_PATH)) {
            details.checks.push('Found credentials file locally');
            credentials = JSON.parse(fs.readFileSync(CREDENTIALS_PATH, 'utf8'));
        } else {
            throw new Error('No credentials found in environment variable OR file.');
        }

        details.clientEmail = credentials.client_email;

        if (credentials.private_key) {
            credentials.private_key = credentials.private_key.replace(/\\n/g, '\n');
            details.checks.push('Repaired private key line breaks');
        }

        const auth = new google.auth.GoogleAuth({
            credentials,
            scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        });

        const sheets = google.sheets({ version: 'v4', auth });
        const spreadsheetId = process.env.GOOGLE_SHEET_ID?.trim();

        if (!spreadsheetId) {
            throw new Error('GOOGLE_SHEET_ID is missing or empty');
        }

        details.spreadsheetIdUsed = spreadsheetId;

        const response = await sheets.spreadsheets.get({
            spreadsheetId,
        });

        return NextResponse.json({
            status: 'success',
            title: response.data.properties?.title,
            sheets: response.data.sheets?.map(s => s.properties?.title),
            details
        });

    } catch (error: any) {
        console.error('❌ Diagnostic failed:', error);
        return NextResponse.json({
            status: 'failed',
            error: error.message,
            stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
            details
        }, { status: 500 });
    }
}
