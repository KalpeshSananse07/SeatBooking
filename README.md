# 🪑 Office Space: Premium Seat Booking App

A sleek, high-perfomance web application for managing office seat bookings with real-time availability and Google Sheets integration.

![Office Space Logo](app/public/logo.png) <!-- Note: Replace with actual logo path if available -->

## 🚀 Key Features

### ⚡ Two Booking Modes
- **Quick Path (Manual Selection)**: Focus on speed. Select a seat, then choose your time for today or tomorrow.
- **Planned Path (Date-First)**: Search across multiple dates. Set your universal time window (9 AM - 9 PM) and see which seats are available for the entire duration.

### 📱 Mobile Excellence
- **Responsive Design**: Full mobile support with intuitive touch interfaces.
- **Smart Layout**: Specialized vertical stacking for time ranges on small screens to prevent overlap.

### 🛡️ Enterprise-Ready Logic
- **Time-Range Conflicts**: Accurate overlap detection at the minute level (15m intervals).
- **Google Sheets Sync**: Automatic logging of every booking with Employee Name, Seat No, Date, and Duration.
- **Seat Locking**: Live 5-minute locking mechanism to prevent double-booking during selection.

### 🔐 Secure & Private
- **Built-in Auth**: User signup and login system.
- **Data Privacy**: Local environment configuration for API keys and database credentials.

---

## 🛠️ Tech Stack

- **Framework**: [Next.js 14](https://nextjs.org/) (App Router)
- **Styling**: Vanilla CSS + [Tailwind CSS](https://tailwindcss.com/)
- **State Management**: [SWR](https://swr.vercel.app/) for real-time data fetching
- **Backend**: Node.js API Routes
- **Storage**: Local JSON Database (Production-ready for small teams)
- **Integration**: [Google Sheets API v4](https://developers.google.com/sheets/api)

---

## ⚙️ Setup & Installation

### 1. Clone the repository
```bash
git clone https://github.com/KalpeshSananse07/SeatBooking.git
cd SeatBooking
```

### 2. Install dependencies
```bash
npm install
```

### 3. Environment Configuration
Create a `.env.local` file in the root directory and add your credentials:
```env
GOOGLE_SHEET_ID=your_spreadsheet_id
# Add other auth/db secrets as needed
```

### 4. Run the development server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

---

## 📁 Project Structure

- `app/` - Next.js App Router (Pages, Components, API)
- `components/` - Reusable UI components (Seat, Modals, Auth)
- `data/` - JSON storage for seats and users
- `lib/` - Utility functions and Google Sheets client
- `public/` - Static assets and icons
- `scripts/` - Maintenance and initialization scripts

---

## 🤝 Contributing

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📜 License

Distributed under the MIT License. See `LICENSE` for more information.

---

<p align="center">Made with ❤️ for modern workplaces</p>
