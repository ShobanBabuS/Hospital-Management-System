(() => {
    const TOKEN_KEY = "hms_auth_token";

    const DEFAULT_TIME_SLOTS = buildDefaultTimeSlots();
    let cachedAvailableSlots = [];

    const views = {
        landing: document.getElementById("view-landing"),
        adminLogin: document.getElementById("view-admin-login"),
        userAuth: document.getElementById("view-user-auth"),
        adminDashboard: document.getElementById("view-admin-dashboard"),
        doctorDashboard: document.getElementById("view-doctor-dashboard"),
        patientDashboard: document.getElementById("view-patient-dashboard"),
    };

    const topbarUser = document.getElementById("topbar-user");
    const topbarRoleBadge = document.getElementById("topbar-role-badge");
    const topbarUsername = document.getElementById("topbar-username");
    const globalAlert = document.getElementById("global-alert");

    function buildDefaultTimeSlots() {
        const slots = [];
        for (let mins = 9 * 60; mins < 18 * 60; mins += 15) {
            slots.push(`${formatMinutes(mins)} - ${formatMinutes(mins + 15)}`);
        }
        return slots;
    }

    function formatMinutes(totalMinutes) {
        const h24 = Math.floor(totalMinutes / 60);
        const m = totalMinutes % 60;
        const period = h24 >= 12 ? "PM" : "AM";
        const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
        return `${h12}:${String(m).padStart(2, "0")} ${period}`;
    }

    function formatDisplayDate(isoDate) {
        const parts = isoDate.split("-");
        if (parts.length !== 3) return isoDate;
        const dateObj = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        if (Number.isNaN(dateObj.getTime())) return isoDate;
        const formatted = dateObj.toLocaleDateString("en-GB", {
            weekday: "short",
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
        return `${formatted} (${isoDate})`;
    }

    function todayIsoDate() {
        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, "0");
        const dd = String(now.getDate()).padStart(2, "0");
        return `${yyyy}-${mm}-${dd}`;
    }

    function getToken() {
        return sessionStorage.getItem(TOKEN_KEY);
    }

    function setToken(token) {
        if (token) {
            sessionStorage.setItem(TOKEN_KEY, token);
        } else {
            sessionStorage.removeItem(TOKEN_KEY);
        }
    }

    function showAlert(el, message, type = "error") {
        if (!el) return;
        el.textContent = message;
        el.className = `alert ${type === "success" ? "alert-success" : "alert-error"}`;
    }

    function hideAlert(el) {
        if (!el) return;
        el.textContent = "";
        el.className = "alert hidden";
    }

    function showView(viewKey) {
        hideAlert(globalAlert);
        Object.entries(views).forEach(([key, section]) => {
            section.classList.toggle("hidden", key !== viewKey);
        });
    }

    function setTopbarSession(session) {
        if (!session) {
            topbarUser.classList.add("hidden");
            topbarRoleBadge.textContent = "";
            topbarUsername.textContent = "";
            return;
        }
        topbarUser.classList.remove("hidden");
        topbarRoleBadge.textContent = session.role;
        topbarRoleBadge.className = `badge badge-${session.role.toLowerCase()}`;
        topbarUsername.textContent = session.name;
    }

    async function apiRequest(path, options = {}) {
        const headers = { ...(options.headers || {}) };
        if (options.body !== undefined) {
            headers["Content-Type"] = "application/json";
        }
        const token = getToken();
        if (token) {
            headers["X-Auth-Token"] = token;
        }

        const response = await fetch(path, {
            method: options.method || "GET",
            headers,
            body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        });

        let payload = null;
        const text = await response.text();
        if (text) {
            try {
                payload = JSON.parse(text);
            } catch {
                payload = { message: text };
            }
        }

        if (!response.ok) {
            const msg = payload?.error || payload?.message || `Request failed (${response.status})`;
            const err = new Error(msg);
            err.status = response.status;
            throw err;
        }
        return payload;
    }

    function switchUserAuthTab(tab) {
        const loginTab = document.getElementById("tab-user-login");
        const signupTab = document.getElementById("tab-patient-signup");
        const loginForm = document.getElementById("form-user-login");
        const signupForm = document.getElementById("form-patient-signup");

        const isLogin = tab === "login";
        loginTab.classList.toggle("active", isLogin);
        loginTab.setAttribute("aria-selected", String(isLogin));
        signupTab.classList.toggle("active", !isLogin);
        signupTab.setAttribute("aria-selected", String(!isLogin));

        loginForm.classList.toggle("hidden", !isLogin);
        signupForm.classList.toggle("hidden", isLogin);
    }

    async function enterDashboard(session) {
        setTopbarSession(session);

        if (session.role === "ADMIN") {
            showView("adminDashboard");
            hideAlert(document.getElementById("admin-doctor-alert"));
            await loadAdminDoctors();
        } else if (session.role === "DOCTOR") {
            showView("doctorDashboard");
            hideAlert(document.getElementById("doctor-slot-alert"));
            document.getElementById("doctor-welcome").textContent = `Welcome, ${session.name}`;
            document.getElementById("doctor-specialty-subtitle").textContent =
                `Specialization: ${session.specialization || "General"} — Publish your 15-minute consultation slots.`;
            await initDoctorDashboard();
        } else if (session.role === "PATIENT") {
            showView("patientDashboard");
            hideAlert(document.getElementById("patient-booking-alert"));
            document.getElementById("patient-welcome").textContent = `Welcome, ${session.name}`;
            await initPatientDashboard();
        }
    }

    // ---------------- Admin Dashboard Logic ----------------
    async function loadAdminDoctors() {
        const tbody = document.getElementById("admin-doctors-tbody");
        const emptyEl = document.getElementById("admin-doctors-empty");
        const tableEl = document.getElementById("admin-doctors-table");
        const countPill = document.getElementById("doctor-count-pill");

        const doctors = await apiRequest("/api/admin/doctors");
        countPill.textContent = `${doctors.length} Doctor${doctors.length === 1 ? "" : "s"}`;

        if (doctors.length === 0) {
            tbody.innerHTML = "";
            tableEl.classList.add("hidden");
            emptyEl.classList.remove("hidden");
            return;
        }

        emptyEl.classList.add("hidden");
        tableEl.classList.remove("hidden");
        tbody.innerHTML = "";

        doctors.forEach((doc) => {
            const tr = document.createElement("tr");

            const tdName = document.createElement("td");
            tdName.textContent = doc.name;

            const tdGmail = document.createElement("td");
            tdGmail.textContent = doc.gmail;

            const tdSpec = document.createElement("td");
            tdSpec.textContent = doc.specialization;

            const tdAction = document.createElement("td");
            const removeBtn = document.createElement("button");
            removeBtn.type = "button";
            removeBtn.className = "btn btn-danger btn-sm";
            removeBtn.textContent = "Remove";
            removeBtn.addEventListener("click", () => handleRemoveDoctor(doc.id, doc.name));
            tdAction.appendChild(removeBtn);

            tr.append(tdName, tdGmail, tdSpec, tdAction);
            tbody.appendChild(tr);
        });
    }

    async function handleRemoveDoctor(doctorId, doctorName) {
        const alertEl = document.getElementById("admin-doctor-alert");
        try {
            await apiRequest(`/api/admin/doctors/${doctorId}`, { method: "DELETE" });
            showAlert(alertEl, `Removed ${doctorName} and their appointment slots.`, "success");
            await loadAdminDoctors();
        } catch (err) {
            showAlert(alertEl, err.message, "error");
        }
    }

    // ---------------- Doctor Dashboard Logic ----------------
    async function initDoctorDashboard() {
        const dateInput = document.getElementById("doctor-slot-date");
        if (!dateInput.value) {
            dateInput.value = todayIsoDate();
        }
        dateInput.min = todayIsoDate();

        const select = document.getElementById("doctor-time-slot");
        let slots = DEFAULT_TIME_SLOTS;
        try {
            const serverSlots = await apiRequest("/api/doctor/time-slots");
            if (Array.isArray(serverSlots) && serverSlots.length > 0) {
                slots = serverSlots;
            }
        } catch {
            // Fall back to deterministic client list
        }

        select.innerHTML = "";
        slots.forEach((label) => {
            const opt = document.createElement("option");
            opt.value = label;
            opt.textContent = label;
            select.appendChild(opt);
        });

        await loadDoctorSlots();
    }

    async function loadDoctorSlots() {
        const tbody = document.getElementById("doctor-slots-tbody");
        const emptyEl = document.getElementById("doctor-slots-empty");
        const tableEl = document.getElementById("doctor-slots-table");
        const countPill = document.getElementById("doctor-slot-count");

        const slots = await apiRequest("/api/doctor/slots");
        countPill.textContent = `${slots.length} Slot${slots.length === 1 ? "" : "s"}`;

        if (slots.length === 0) {
            tbody.innerHTML = "";
            tableEl.classList.add("hidden");
            emptyEl.classList.remove("hidden");
            return;
        }

        emptyEl.classList.add("hidden");
        tableEl.classList.remove("hidden");
        tbody.innerHTML = "";

        slots.forEach((slot) => {
            const tr = document.createElement("tr");

            const tdDate = document.createElement("td");
            tdDate.textContent = formatDisplayDate(slot.slotDate);

            const tdTime = document.createElement("td");
            tdTime.textContent = slot.timeSlot;

            const tdStatus = document.createElement("td");
            const badge = document.createElement("span");
            badge.className = `badge ${slot.booked ? "badge-booked" : "badge-available"}`;
            badge.textContent = slot.booked ? "Booked" : "Available";
            tdStatus.appendChild(badge);

            const tdPatient = document.createElement("td");
            tdPatient.textContent = slot.booked ? (slot.bookedByPatientName || "Booked") : "—";

            const tdAction = document.createElement("td");
            if (!slot.booked) {
                const delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.className = "btn btn-outline btn-sm";
                delBtn.textContent = "Delete";
                delBtn.addEventListener("click", () => handleDeleteDoctorSlot(slot.id));
                tdAction.appendChild(delBtn);
            } else {
                tdAction.textContent = "Locked";
            }

            tr.append(tdDate, tdTime, tdStatus, tdPatient, tdAction);
            tbody.appendChild(tr);
        });
    }

    async function handleDeleteDoctorSlot(slotId) {
        const alertEl = document.getElementById("doctor-slot-alert");
        try {
            await apiRequest(`/api/doctor/slots/${slotId}`, { method: "DELETE" });
            showAlert(alertEl, "Slot deleted.", "success");
            await loadDoctorSlots();
        } catch (err) {
            showAlert(alertEl, err.message, "error");
        }
    }

    // ---------------- Patient Dashboard Logic ----------------
    async function initPatientDashboard() {
        await Promise.all([loadPatientSpecializations(), loadPatientBookings()]);
    }

    async function loadPatientSpecializations(preserveSelection = false) {
        const specSelect = document.getElementById("patient-specialization");
        const specHint = document.getElementById("patient-spec-hint");
        const previousSpec = preserveSelection ? specSelect.value : "";

        const specs = await apiRequest("/api/patient/specializations");
        specSelect.innerHTML = '<option value="">-- Select Specialist --</option>';

        if (specs.length === 0) {
            specHint.textContent = "No specialists have been added by the Admin yet.";
            resetDateAndSlotSelects("-- No available dates --", "-- No available time slots --");
            return;
        }

        specHint.textContent = `${specs.length} specialist categor${specs.length === 1 ? "y" : "ies"} available.`;
        specs.forEach((spec) => {
            const opt = document.createElement("option");
            opt.value = spec;
            opt.textContent = spec;
            specSelect.appendChild(opt);
        });

        if (previousSpec && specs.includes(previousSpec)) {
            specSelect.value = previousSpec;
            await loadAvailableSlotsForSpecialization(previousSpec);
        } else {
            resetDateAndSlotSelects("-- Select Date --", "-- Select Time Slot --");
        }
    }

    function resetDateAndSlotSelects(datePlaceholder, timePlaceholder) {
        const dateSelect = document.getElementById("patient-slot-date");
        const timeSelect = document.getElementById("patient-time-slot");
        const previewEl = document.getElementById("selected-slot-preview");
        const bookBtn = document.getElementById("btn-book-slot");

        cachedAvailableSlots = [];
        dateSelect.innerHTML = `<option value="">${datePlaceholder}</option>`;
        dateSelect.disabled = true;

        timeSelect.innerHTML = `<option value="">${timePlaceholder}</option>`;
        timeSelect.disabled = true;

        previewEl.classList.add("hidden");
        previewEl.textContent = "";
        bookBtn.disabled = true;
    }

    async function loadAvailableSlotsForSpecialization(specialization) {
        const dateSelect = document.getElementById("patient-slot-date");
        const alertEl = document.getElementById("patient-booking-alert");

        if (!specialization) {
            resetDateAndSlotSelects("-- Select Date --", "-- Select Time Slot --");
            return;
        }

        const schedule = await apiRequest(
            `/api/patient/available-slots?specialization=${encodeURIComponent(specialization)}`
        );
        cachedAvailableSlots = schedule.slots || [];

        if (!schedule.availableDates || schedule.availableDates.length === 0) {
            resetDateAndSlotSelects(
                `No open dates for ${specialization}`,
                "No open 15-minute slots"
            );
            return;
        }

        dateSelect.innerHTML = '<option value="">-- Select Date --</option>';
        schedule.availableDates.forEach((dateStr) => {
            const opt = document.createElement("option");
            opt.value = dateStr;
            opt.textContent = formatDisplayDate(dateStr);
            dateSelect.appendChild(opt);
        });
        dateSelect.disabled = false;

        // Auto-select first available date so available time slots populate immediately
        dateSelect.value = schedule.availableDates[0];
        populateTimeSlotsForDate(schedule.availableDates[0]);
        if (alertEl.classList.contains("alert-error")) {
            hideAlert(alertEl);
        }
    }

    function populateTimeSlotsForDate(selectedDate) {
        const timeSelect = document.getElementById("patient-time-slot");
        const previewEl = document.getElementById("selected-slot-preview");
        const bookBtn = document.getElementById("btn-book-slot");

        if (!selectedDate) {
            timeSelect.innerHTML = '<option value="">-- Select Time Slot --</option>';
            timeSelect.disabled = true;
            previewEl.classList.add("hidden");
            bookBtn.disabled = true;
            return;
        }

        const matching = cachedAvailableSlots.filter((s) => s.slotDate === selectedDate);
        if (matching.length === 0) {
            timeSelect.innerHTML = '<option value="">No open slots on this date</option>';
            timeSelect.disabled = true;
            previewEl.classList.add("hidden");
            bookBtn.disabled = true;
            return;
        }

        timeSelect.innerHTML = '<option value="">-- Select Time Slot --</option>';
        matching.forEach((slot) => {
            const opt = document.createElement("option");
            opt.value = String(slot.id);
            opt.textContent = `${slot.timeSlot} — ${slot.doctorName}`;
            timeSelect.appendChild(opt);
        });
        timeSelect.disabled = false;
        timeSelect.value = String(matching[0].id);
        updateSelectedSlotPreview();
    }

    function updateSelectedSlotPreview() {
        const timeSelect = document.getElementById("patient-time-slot");
        const previewEl = document.getElementById("selected-slot-preview");
        const bookBtn = document.getElementById("btn-book-slot");

        const slotId = Number(timeSelect.value);
        const slot = cachedAvailableSlots.find((s) => s.id === slotId);

        if (!slot) {
            previewEl.classList.add("hidden");
            previewEl.textContent = "";
            bookBtn.disabled = true;
            return;
        }

        previewEl.textContent =
            `Selected: ${slot.specialization} with ${slot.doctorName} on ${formatDisplayDate(slot.slotDate)} at ${slot.timeSlot}`;
        previewEl.classList.remove("hidden");
        bookBtn.disabled = false;
    }

    async function loadPatientBookings() {
        const tbody = document.getElementById("patient-bookings-tbody");
        const emptyEl = document.getElementById("patient-bookings-empty");
        const tableEl = document.getElementById("patient-bookings-table");
        const countPill = document.getElementById("patient-booking-count");

        const bookings = await apiRequest("/api/patient/bookings");
        countPill.textContent = `${bookings.length} Booked`;

        if (bookings.length === 0) {
            tbody.innerHTML = "";
            tableEl.classList.add("hidden");
            emptyEl.classList.remove("hidden");
            return;
        }

        emptyEl.classList.add("hidden");
        tableEl.classList.remove("hidden");
        tbody.innerHTML = "";

        bookings.forEach((b) => {
            const tr = document.createElement("tr");

            const tdDoc = document.createElement("td");
            tdDoc.textContent = b.doctorName;

            const tdSpec = document.createElement("td");
            tdSpec.textContent = b.specialization;

            const tdDate = document.createElement("td");
            tdDate.textContent = formatDisplayDate(b.slotDate);

            const tdTime = document.createElement("td");
            tdTime.textContent = b.timeSlot;

            const tdStatus = document.createElement("td");
            const badge = document.createElement("span");
            badge.className = "badge badge-available";
            badge.textContent = "Confirmed";
            tdStatus.appendChild(badge);

            tr.append(tdDoc, tdSpec, tdDate, tdTime, tdStatus);
            tbody.appendChild(tr);
        });
    }

    // ---------------- Event Wiring ----------------
    document.getElementById("btn-go-admin-login").addEventListener("click", () => {
        hideAlert(document.getElementById("admin-login-alert"));
        document.getElementById("form-admin-login").reset();
        showView("adminLogin");
    });

    document.getElementById("btn-go-user-login").addEventListener("click", () => {
        hideAlert(document.getElementById("user-auth-alert"));
        document.getElementById("form-user-login").reset();
        document.getElementById("form-patient-signup").reset();
        switchUserAuthTab("login");
        showView("userAuth");
    });

    document.querySelectorAll("[data-nav='landing']").forEach((btn) => {
        btn.addEventListener("click", () => showView("landing"));
    });

    document.getElementById("tab-user-login").addEventListener("click", () => {
        hideAlert(document.getElementById("user-auth-alert"));
        switchUserAuthTab("login");
    });

    document.getElementById("tab-patient-signup").addEventListener("click", () => {
        hideAlert(document.getElementById("user-auth-alert"));
        switchUserAuthTab("signup");
    });

    document.getElementById("btn-logout").addEventListener("click", async () => {
        try {
            await apiRequest("/api/auth/logout", { method: "POST" });
        } catch {
            // Clear local session regardless
        }
        setToken(null);
        setTopbarSession(null);
        showView("landing");
    });

    // Admin Login Submit
    document.getElementById("form-admin-login").addEventListener("submit", async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById("admin-login-alert");
        hideAlert(alertEl);

        const name = document.getElementById("admin-login-name").value;
        const password = document.getElementById("admin-login-password").value;

        try {
            const session = await apiRequest("/api/auth/admin/login", {
                method: "POST",
                body: { name, password },
            });
            setToken(session.token);
            await enterDashboard(session);
        } catch (err) {
            showAlert(alertEl, err.message, "error");
        }
    });

    // Unified Patient & Doctor Login Submit
    document.getElementById("form-user-login").addEventListener("submit", async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById("user-auth-alert");
        hideAlert(alertEl);

        const name = document.getElementById("user-login-name").value;
        const password = document.getElementById("user-login-password").value;

        try {
            const session = await apiRequest("/api/auth/user/login", {
                method: "POST",
                body: { name, password },
            });
            setToken(session.token);
            await enterDashboard(session);
        } catch (err) {
            showAlert(alertEl, err.message, "error");
        }
    });

    // Patient Sign Up Submit (4 fields + exact password match check)
    document.getElementById("form-patient-signup").addEventListener("submit", async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById("user-auth-alert");
        hideAlert(alertEl);

        const name = document.getElementById("signup-name").value;
        const gmail = document.getElementById("signup-gmail").value;
        const password = document.getElementById("signup-password").value;
        const confirmPassword = document.getElementById("signup-confirm-password").value;

        if (password !== confirmPassword) {
            showAlert(alertEl, "Password not matched", "error");
            return;
        }

        try {
            const res = await apiRequest("/api/auth/patient/signup", {
                method: "POST",
                body: { name, gmail, password, confirmPassword },
            });
            document.getElementById("form-patient-signup").reset();
            switchUserAuthTab("login");
            document.getElementById("user-login-name").value = res.name || name.trim();
            document.getElementById("user-login-password").value = "";
            showAlert(alertEl, res.message || "Patient registered successfully. Please log in.", "success");
        } catch (err) {
            showAlert(alertEl, err.message, "error");
        }
    });

    // Admin Add Doctor Submit
    document.getElementById("form-add-doctor").addEventListener("submit", async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById("admin-doctor-alert");
        hideAlert(alertEl);

        const name = document.getElementById("doc-name").value;
        const gmail = document.getElementById("doc-gmail").value;
        const password = document.getElementById("doc-password").value;
        const confirmPassword = document.getElementById("doc-confirm-password").value;
        const specialization = document.getElementById("doc-specialization").value;

        if (password !== confirmPassword) {
            showAlert(alertEl, "Password not matched", "error");
            return;
        }

        try {
            const added = await apiRequest("/api/admin/doctors", {
                method: "POST",
                body: { name, gmail, password, confirmPassword, specialization },
            });
            document.getElementById("form-add-doctor").reset();
            showAlert(alertEl, `Doctor "${added.name}" (${added.specialization}) added.`, "success");
            await loadAdminDoctors();
        } catch (err) {
            showAlert(alertEl, err.message, "error");
        }
    });

    // Doctor Publish Slot Submit
    document.getElementById("form-doctor-slot").addEventListener("submit", async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById("doctor-slot-alert");
        hideAlert(alertEl);

        const slotDate = document.getElementById("doctor-slot-date").value;
        const timeSlot = document.getElementById("doctor-time-slot").value;

        try {
            await apiRequest("/api/doctor/slots", {
                method: "POST",
                body: { slotDate, timeSlot },
            });
            showAlert(alertEl, `Published slot ${timeSlot} on ${formatDisplayDate(slotDate)}.`, "success");
            await loadDoctorSlots();
        } catch (err) {
            showAlert(alertEl, err.message, "error");
        }
    });

    // Patient Dynamic Controls
    document.getElementById("patient-specialization").addEventListener("change", async (e) => {
        const alertEl = document.getElementById("patient-booking-alert");
        hideAlert(alertEl);
        try {
            await loadAvailableSlotsForSpecialization(e.target.value);
        } catch (err) {
            showAlert(alertEl, err.message, "error");
        }
    });

    document.getElementById("patient-slot-date").addEventListener("change", (e) => {
        populateTimeSlotsForDate(e.target.value);
    });

    document.getElementById("patient-time-slot").addEventListener("change", () => {
        updateSelectedSlotPreview();
    });

    document.getElementById("form-patient-book").addEventListener("submit", async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById("patient-booking-alert");
        hideAlert(alertEl);

        const slotId = document.getElementById("patient-time-slot").value;
        if (!slotId) {
            showAlert(alertEl, "Please select an available date and time slot.", "error");
            return;
        }

        try {
            const booked = await apiRequest(`/api/patient/book/${slotId}`, {
                method: "POST",
            });
            showAlert(
                alertEl,
                `Appointment booked with ${booked.doctorName} (${booked.specialization}) on ${formatDisplayDate(booked.slotDate)} at ${booked.timeSlot}.`,
                "success"
            );
            await Promise.all([
                loadPatientSpecializations(true),
                loadPatientBookings(),
            ]);
        } catch (err) {
            showAlert(alertEl, err.message, "error");
            await loadPatientSpecializations(true);
        }
    });

    // Restore active session on page reload
    async function bootstrap() {
        const token = getToken();
        if (!token) {
            showView("landing");
            return;
        }
        try {
            const session = await apiRequest("/api/auth/session");
            await enterDashboard(session);
        } catch {
            setToken(null);
            setTopbarSession(null);
            showView("landing");
        }
    }

    bootstrap();
})();
