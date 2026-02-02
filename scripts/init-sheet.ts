import { initializeSheet } from '../lib/googleSheets';

async function setup() {
    console.log('Initializing Google Sheet with headers...');
    await initializeSheet();
    console.log('Done! Check your Google Sheet.');
    process.exit(0);
}

setup();
