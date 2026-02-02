# Google Sheets Setup Guide

This guide will help you set up Google Sheets integration for automatic booking logs.

## Step 1: Create Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Click "Select a Project" → "New Project"
3. Give it a name (e.g., "Seat Booking") and click "Create"

## Step 2: Enable Google Sheets API

1. In your project, go to "APIs & Services" → "Library"
2. Search for "Google Sheets API"
3. Click on it and press "Enable"

## Step 3: Create Service Account

1. Go to "APIs & Services" → "Credentials"
2. Click "Create Credentials" → "Service Account"
3. Fill in:
   - **Name**: seat-booking-logger (or any name)
   - Click "Create and Continue"
4. Skip the optional steps and click "Done"

## Step 4: Download Credentials

1. Click on the service account you just created
2. Go to the "Keys" tab
3. Click "Add Key" → "Create New Key"
4. Choose "JSON" format
5. Click "Create" - A JSON file will download

## Step 5: Save Credentials to Project

1. Create a folder named `credentials` in your project root:
   ```
   SeatBooking/
   ├── credentials/
   │   └── google-sheets-credentials.json  <-- Place your file here
   ```
2. Rename the downloaded JSON file to `google-sheets-credentials.json`
3. Move it to the `credentials` folder

## Step 6: Create Google Sheet

1. Go to [Google Sheets](https://sheets.google.com)
2. Create a new blank spreadsheet
3. Name it "Seat Bookings" (or any name you prefer)
4. Copy the **Sheet ID** from the URL:
   ```
   https://docs.google.com/spreadsheets/d/SHEET_ID_HERE/edit
                                              ^^^^^^^^^^^^^ Copy this part
   ```

## Step 7: Share Sheet with Service Account

1. Open your credentials JSON file
2. Find the `"client_email"` field - it looks like:
   ```
   seat-booking-logger@project-name.iam.gserviceaccount.com
   ```
3. In your Google Sheet, click "Share"
4. Paste that email address
5. Give it "Editor" permissions
6. Uncheck "Notify people" (it's a bot, not a real person)
7. Click "Share"

## Step 8: Update Environment Variables

1. Open `.env.local` in your project
2. Replace `your_google_sheet_id_here` with your actual Sheet ID:
   ```env
   GOOGLE_SHEET_ID=1abc123xyz-your-actual-sheet-id
   ```
3. Save the file

## Step 9: Restart Your Application

```bash
npm run dev
```

## Step 10: Test It!

1. Book a seat in the application
2. Check your Google Sheet
3. You should see a new row with:
   - Employee Name
   - Seat No
   - Booking Date
   - Booking Time

## Troubleshooting

**Nothing appears in the sheet:**
- Check the browser console and terminal for errors
- Verify the Sheet ID is correct
- Make sure the service account email has Editor access to the sheet

**"Credentials not found" warning:**
- Check the credentials file is in `credentials/google-sheets-credentials.json`
- Verify the file is valid JSON

**Permission errors:**
- Make sure you shared the sheet with the service account email
- Give Editor permissions, not just Viewer
