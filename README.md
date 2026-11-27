# Hospital Management System (Apex Health Care)

A full-stack **Hospital Management System** built with **Java 25**, **Spring Boot 4.1.3**, **Gradle 9.5.0**, **SQLite**, and a responsive vanilla **HTML / CSS / JavaScript** frontend.

---

## Tech Stack

- **Backend:** Java 25, Spring Boot 4.1.3 (`spring-boot-starter-webmvc`, `spring-boot-starter-data-jpa`)
- **Database:** Embedded local SQLite (`hospital.db`) via `org.xerial:sqlite-jdbc:3.54.1.0` and `org.hibernate.orm:hibernate-community-dialects` (`SQLiteDialect`)
- **Build Tool:** Gradle Wrapper (`9.5.0`)
- **Frontend:** Vanilla HTML/CSS/JS single-page portal (`src/main/resources/static/`) with local SVG/PNG assets (`src/main/resources/static/assets/`)

---

## Key Features

### 1. Landing Portal
- Role entry portals for **Admin Login** and **Patient & Doctor Login**.
- Live public facility metrics (`GET /api/public/stats`) showing registered doctors, available OPD slots, and active specialties.
- Navigation modals for **Clinical Services**, **Departments**, **Emergency Contact**, and **Need Help?**.

### 2. Admin Portal (`Hospital` / `Hospital`)
- Dedicated Admin sign-in gateway (no self-registration).
- Live overview metrics (`GET /api/admin/stats`) tracking total doctors, active departments, and published/booked slots.
- **Add Doctors** with Name, Gmail, Password, Confirm Password validation, and Specialization (preset suggestions or custom values).
- **Registered Doctors Directory** with search, specialization filters, CSV export, and cascade doctor removal (deletes the doctor along with associated appointment slots and prescriptions).

### 3. Unified Patient & Doctor Auth
- Single login form (`POST /api/auth/user/login`) that detects whether the account belongs to a Doctor or Patient and routes automatically, showing `"Incorrect password or name"` on invalid credentials.
- **Patient Sign Up** (`POST /api/auth/patient/signup`) with 4 required fields (`User Name`, `Gmail`, `Password`, `Confirm Password`), live password strength meter, and `"Password not matched"` validation.

### 4. Doctor Dashboard
- Publish open **15-minute consultation slots** (`9:00 AM` – `6:00 PM`, 36 intervals across any selected date).
- Filter published slots (`All Upcoming`, `Available`, `Booked`), inspect booked **Patient Details**, delete unbooked slots, print a formatted **Day Sheet**, or export **Schedule (.CSV)**.
- **Prescription Manager (`+ Add Prescription`)**: Next to any booked patient's details, doctors can prescribe tablets with a **`Morning · Afternoon · Night`** schedule in `( M A N )` format (e.g., `( 1 0 1 )`), adjusted with **`+`** / **`-`** stepper controls and optional clinical notes.

### 5. Patient Dashboard
- Dynamically populated **Specialization** dropdown driven by Admin-registered doctors, paired with dynamic unbooked consultation **Dates** and **15-Minute Slots**.
- **Atomic exclusive booking** (`POST /api/patient/book/{slotId}`) immediately marks the selected slot as booked in SQLite so no two patients can claim the same window.
- **My Confirmed Appointments** with printable Appointment Slips and quick access to linked prescriptions.
- **My Prescriptions** section listing prescribed medicines, clinical notes, and `( M A N )` Morning / Afternoon / Night tablet schedules synced from the doctor's dashboard.

---

## Project Structure

```text
src/
├── main/
│   ├── java/com/hospital/
│   │   ├── HospitalApplication.java
│   │   ├── config/          # Web configuration
│   │   ├── controller/      # Auth, Admin, Doctor, Patient, Public REST controllers
│   │   ├── dto/             # Request/response records
│   │   ├── entity/          # Doctor, Patient, AppointmentSlot, Prescription, UserSession
│   │   ├── exception/       # ApiException & GlobalExceptionHandler
│   │   ├── repository/      # Spring Data JPA repositories
│   │   ├── service/         # Auth, Admin, Doctor, Patient business logic
│   │   └── util/            # Password hashing & 15-min TimeSlotCatalog
│   └── resources/
│       ├── application.properties
│       └── static/          # index.html, styles.css, app.js, assets/
└── test/
    └── java/com/hospital/
        └── HospitalApplicationTests.java
```

---

## REST API Overview

| Scope | Endpoints |
| :--- | :--- |
| **Public** | `GET /api/public/stats` |
| **Auth** | `POST /api/auth/admin/login`, `POST /api/auth/user/login`, `POST /api/auth/patient/signup`, `GET /api/auth/session`, `POST /api/auth/logout` |
| **Admin** | `GET /api/admin/doctors`, `GET /api/admin/stats`, `POST /api/admin/doctors`, `DELETE /api/admin/doctors/{doctorId}` |
| **Doctor** | `GET /api/doctor/time-slots`, `GET /api/doctor/slots`, `POST /api/doctor/slots`, `DELETE /api/doctor/slots/{slotId}`, `GET /api/doctor/slots/{slotId}/prescriptions`, `POST /api/doctor/slots/{slotId}/prescriptions`, `DELETE /api/doctor/prescriptions/{prescriptionId}` |
| **Patient** | `GET /api/patient/specializations`, `GET /api/patient/available-slots`, `POST /api/patient/book/{slotId}`, `GET /api/patient/bookings`, `GET /api/patient/prescriptions` |

---

## Prerequisites

- **Java 25 (JDK 25)** installed and available on `PATH`.
- No external database installation required — SQLite creates `hospital.db` automatically in the project root on startup.

---

## Configuration

Settings in [application.properties](src/main/resources/application.properties) support optional environment variable overrides:

- `PORT` — HTTP server port (defaults to `8080`)
- `HOSPITAL_DB_URL` — JDBC connection URL (defaults to `jdbc:sqlite:hospital.db`)

---

## Running Locally

### Option 1: Using Gradle Wrapper

**Windows (PowerShell / CMD):**
```powershell
.\gradlew.bat bootRun
```

**macOS / Linux:**
```bash
./gradlew bootRun
```

### Option 2: Build and Run Executable JAR

```powershell
.\gradlew.bat bootJar
java --enable-native-access=ALL-UNNAMED -jar build/libs/hospital-management-system-1.0.0.jar
```

Open **`http://localhost:8080`** in your browser.

- **Default Admin Credentials:** Name `Hospital` / Password `Hospital`

---

## Running Tests

Run the end-to-end integration test suite (`HospitalApplicationTests`) against an isolated test SQLite database (`build/test-hospital.db`):

```powershell
.\gradlew.bat test
```
