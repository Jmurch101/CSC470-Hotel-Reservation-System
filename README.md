# Hotel Reservation System

**CSC470 - School Project**

A comprehensive hotel reservation management system built with React and TypeScript. This application implements a full-featured reservation system with multiple reservation types, automated policy enforcement, room availability tracking, and comprehensive reporting capabilities.

## 📋 Project Overview

This is a school project developed for CSC470 (Object-Oriented Analysis and Design). The system manages hotel reservations with support for multiple reservation types, each with specific policies and payment requirements.

## ✨ Features

### Reservation Management
- **Multiple Reservation Types:**
  - **Prepaid Reservations** - 75% of base rate, paid in full at booking, must be made 90+ days in advance
  - **60-Day Advance Reservations** - 85% of base rate, email reminders at 45 days, payment required 30 days before arrival
  - **Conventional Reservations** - Pay at checkout, credit card required, first day charge for no-shows/cancellations
  - **Incentive Reservations** - Dynamic pricing based on occupancy (20% discount when occupancy ≤60% within 30 days)

### Core Functionality
- ✅ Add, update, and cancel reservations
- ✅ Automatic no-show detection and policy enforcement
- ✅ Room availability tracking (45 room capacity)
- ✅ Base rate management with date-based pricing
- ✅ Comprehensive validation for all input fields
- ✅ Activity logging for all system actions
- ✅ User authentication with role-based access (Manager, Clerk, Auditor)

### Specialized Views
- **Reservations Dashboard** - Overview of all reservations with search functionality
- **60-Day Advance Audit** - Monitor and manage 60-day reservations, email reminders, and payment tracking
- **No-Show Verification** - Verify correct handling of no-shows and canceled reservations
- **Room Availability** - Real-time room occupancy and availability browsing
- **Reports Center** - Generate various reservation and financial reports
- **Activity Log** - Track all system activities and user contributions

### Automated Features
- Automatic no-show detection for missed arrivals
- Automatic cancellation of unpaid 60-day reservations
- Email reminder generation for 60-day reservations
- Real-time amount due calculations
- Policy enforcement on login and reservation changes

## 🛠️ Technology Stack

- **Frontend:** React 19.2.0
- **Language:** TypeScript 5.8.2
- **Build Tool:** Vite 6.2.0
- **Styling:** CSS with custom dark theme

## 🚀 Getting Started

### Prerequisites
- Node.js (v18 or higher recommended)
- npm or yarn

### Installation

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd CSC470Project
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Run the development server:
   ```bash
   npm run dev
   ```

4. Open your browser and navigate to the URL shown in the terminal (typically `http://localhost:5173`)

### Build for Production

```bash
npm run build
```

The production build will be in the `dist/` directory.

## 👤 Test Accounts

The system includes several test user accounts:

- **Manager Account:**
  - ID: `1234567`
  - Password: `SecurePass!7`
  - Name: Ophelia Manager

- **Clerk Account:**
  - ID: `5555555`
  - Password: `FrontDesk#1`
  - Name: Casey Clerk

- **Auditor Account:**
  - ID: `7654321`
  - Password: `Audit2025`
  - Name: Harper Auditor

## 📁 Project Structure

```
CSC470Project/
├── src/
│   ├── App.tsx                 # Main application component
│   ├── components/             # Reusable React components
│   │   ├── DateInput.tsx
│   │   └── ExpirationDateInput.tsx
│   ├── data/                   # Sample data and initial state
│   │   ├── baseRates.ts
│   │   ├── reservations.ts
│   │   └── users.ts
│   ├── types.ts                # TypeScript type definitions
│   └── utils/                  # Utility functions
│       ├── dates.ts
│       └── validators.ts
├── index.html
├── index.css
├── package.json
└── README.md
```

## 🎯 Key Features in Detail

### Reservation Policies

1. **Prepaid Reservations:**
   - Must be booked 90+ days in advance
   - 75% of base rate
   - Full payment required at booking
   - No refunds on cancellation
   - Can be changed (subject to availability) with additional charges

2. **60-Day Advance Reservations:**
   - 85% of base rate
   - Email reminder sent 45 days before arrival
   - Must pay 85% deposit within 15 days of reminder
   - Final payment due 15 days before arrival
   - Auto-cancelled if unpaid 30 days before arrival
   - No refunds on cancellation

3. **Conventional Reservations:**
   - Pay at end of stay
   - Credit card required at booking
   - First day's charge for no-shows or cancellations <3 days before arrival
   - Can be made/changed at any time

4. **Incentive Reservations:**
   - 20% discount when booking <30 days out and occupancy ≤60%
   - Pay at end of stay
   - Same cancellation rules as conventional

### Validation

The system includes comprehensive validation for:
- Employee IDs (7 digits)
- Passwords (complexity requirements)
- Reservation IDs (7 digits)
- Guest information (name, address, phone, email)
- Credit card information
- Dates and reservation windows
- Payment amounts
- Base rates

## 📊 Reports

The system generates several reports:
- Incentive Reservation Detail
- Accommodation Bill Summary
- Daily Arrivals
- Expected Room Income
- And more...

## 🔒 Security Features

- User authentication with password validation
- Account locking mechanism
- Role-based access control
- Activity logging for audit trails

## 📝 Notes

- This is a **school project** for educational purposes
- Sample data is included for testing and demonstration
- The system implements comprehensive validation as required by the course
- All reservation policies are automatically enforced

## 👨‍💻 Development

This project was developed as part of CSC470 coursework, implementing object-oriented design principles and comprehensive validation requirements.

## 📄 License

This project is created for educational purposes as part of a school assignment.

---

**Course:** CSC470 - Object-Oriented Analysis and Design  
**Project Type:** Hotel Reservation Management System
