# Hospital Management System

A complete full-stack **Hospital Management System** built with **Java 25**, **Spring Boot 4.1.3**, **HTML / CSS / JavaScript**, and an embedded local **SQLite** database (`hospital.db`).

## Features

- **Main Landing Page**: Choose between **Admin Login** and **Patient & Doctor Login**.
- **Admin Dashboard** (`Hospital` / `Hospital`):
  - Add multiple doctors with Name, Gmail, Password, Confirm Password validation, and Specialization (e.g., Skin, Heart, Liver, Eyes).
  - View all registered doctors and remove any doctor along with their associated appointment slots.
- **Unified Patient & Doctor Login + Patient Sign Up**:
  - Single login screen for both Patients and Doctors that automatically detects role and routes to the appropriate dashboard.
  - Patient registration with 4 fields (`User Name`, `Gmail`, `Password`, `Confirm Password`) and `"Password not matched"` validation.
- **Doctor Dashboard**:
  - Publish availability using a full date selector (day, month, year) and a 15-minute time slot dropdown from `9:00 AM` to `6:00 PM` (36 intervals).
  - View all saved slots and see whether each slot is `Available` or `Booked` (with patient name).
- **Patient Dashboard**:
  - Specialist dropdown dynamically populated from specializations of doctors added by the Admin.
  - Dynamic available dates and 15-minute slots updated to reflect only unbooked slots for the chosen specialty.
  - Atomic exclusive booking that immediately marks the slot as booked in SQLite so no other patient can book it.

## Prerequisites

- **Java 25** (JDK 25 installed and on `PATH`)
- No external database setup required — SQLite (`hospital.db`) is created automatically on startup.

## Run Instructions

1. Start the application using the Gradle Wrapper:

   **Windows (PowerShell / CMD):**
   ```powershell
   .\gradlew.bat bootRun
   ```

   **macOS / Linux:**
   ```bash
   ./gradlew bootRun
   ```

2. Open your browser to:
   ```
   http://localhost:8080
   ```

3. **Admin Credentials:**
   - **Admin Name:** `Hospital`
   - **Password:** `Hospital`

## Running Tests

Run the end-to-end integration tests:

```powershell
.\gradlew.bat test
```
