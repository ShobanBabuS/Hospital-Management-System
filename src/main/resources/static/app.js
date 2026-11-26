(() => {
    const TOKEN_KEY = "hms_auth_token";
    const DEFAULT_TIME_SLOTS = buildDefaultTimeSlots();

    let currentSession = null;
    let adminDoctorsCache = [];
    let adminStatsCache = null;
    let activeSpecialtyFilter = "";
    let doctorSlotsCache = [];
    let activeDoctorFilter = "all";
    let cachedAvailableSlots = [];
    let patientPrescriptionsCache = [];
    let activeRxSlot = null;
    const rxDose = { morning: 0, afternoon: 0, night: 0 };

    const views = {
        landing: document.getElementById("view-landing"),
        adminLogin: document.getElementById("view-admin-login"),
        userAuth: document.getElementById("view-user-auth"),
        adminDashboard: document.getElementById("view-admin-dashboard"),
        doctorDashboard: document.getElementById("view-doctor-dashboard"),
        patientDashboard: document.getElementById("view-patient-dashboard"),
    };

    const workspaceShell = document.getElementById("workspace-shell");
    const landingNav = document.getElementById("landing-nav");
    const headerUserBlock = document.getElementById("header-user-block");
    const headerGuestAvatar = document.getElementById("header-guest-avatar");
    const headerUserName = document.getElementById("header-user-name");
    const headerUserRole = document.getElementById("header-user-role");

    const SIDEBAR_ICONS = {
        admin: { active: "assets/admin/c6751.svg", inactive: "assets/doctor/d689c.svg" },
        doctor: { active: "assets/doctor/b0ae6.svg", inactive: "assets/admin/92480.svg" },
        patient: { active: "assets/patient/6e910.svg", inactive: "assets/admin/67647.svg" },
    };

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
        if (!isoDate) return "";
        const parts = isoDate.split("-");
        if (parts.length !== 3) return isoDate;
        const dateObj = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        if (Number.isNaN(dateObj.getTime())) return isoDate;
        return dateObj.toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
    }

    function todayIsoDate() {
        const now = new Date();
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, "0");
        const dd = String(now.getDate()).padStart(2, "0");
        return `${yyyy}-${mm}-${dd}`;
    }

    function getInitials(name) {
        if (!name) return "U";
        const cleaned = name.replace(/^Dr\.\s*/i, "").trim();
        const words = cleaned.split(/\s+/).filter(Boolean);
        if (words.length >= 2) {
            return (words[0][0] + words[1][0]).toUpperCase();
        }
        return cleaned.slice(0, 2).toUpperCase() || "U";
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
        el.className = `clinical-alert ${type === "success" ? "alert-success" : "alert-error"}`;
    }

    function hideAlert(el) {
        if (!el) return;
        el.textContent = "";
        el.className = "clinical-alert hidden";
    }

    function showView(viewKey) {
        const isWorkspace =
            viewKey === "adminDashboard" ||
            viewKey === "doctorDashboard" ||
            viewKey === "patientDashboard";

        workspaceShell.classList.toggle("hidden", !isWorkspace);
        landingNav.classList.toggle("hidden", viewKey !== "landing");

        Object.entries(views).forEach(([key, section]) => {
            section.classList.toggle("hidden", key !== viewKey);
        });
    }

    function updateHeaderSession(session) {
        currentSession = session;
        if (!session) {
            headerUserBlock.classList.add("hidden");
            headerGuestAvatar.classList.remove("hidden");
            return;
        }
        headerGuestAvatar.classList.add("hidden");
        headerUserBlock.classList.remove("hidden");
        headerUserName.textContent = session.name;
        headerUserRole.textContent =
            session.role === "ADMIN"
                ? "Hospital Administrator"
                : session.role === "DOCTOR"
                ? session.specialization || "Attending Physician"
                : "Registered Patient";
    }

    function updateSidebarActive(activeRole) {
        const mapping = [
            { id: "side-nav-admin", key: "admin", role: "ADMIN" },
            { id: "side-nav-doctor", key: "doctor", role: "DOCTOR" },
            { id: "side-nav-patient", key: "patient", role: "PATIENT" },
        ];
        mapping.forEach(({ id, key, role }) => {
            const btn = document.getElementById(id);
            const isActive = role === activeRole;
            btn.classList.toggle("active", isActive);
            const slot = btn.querySelector(".side-icon-slot");
            const src = isActive ? SIDEBAR_ICONS[key].active : SIDEBAR_ICONS[key].inactive;
            slot.innerHTML = `<img src="${src}" alt="" width="16" height="16">`;
        });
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

    // ---------------- Landing Stats ----------------
    async function loadLandingStats() {
        try {
            const stats = await apiRequest("/api/public/stats");
            document.getElementById("landing-stat-doctors").textContent = String(stats.totalDoctors ?? 0);
            document.getElementById("landing-stat-slots").textContent = String(stats.availableSlots ?? 0);
            document.getElementById("landing-stat-depts").textContent = String(stats.totalDepartments ?? 0);
        } catch {
            // Keep default 0 display if unavailable
        }
    }

    // ---------------- Enter Role Dashboard ----------------
    async function enterDashboard(session) {
        updateHeaderSession(session);
        updateSidebarActive(session.role);

        if (session.role === "ADMIN") {
            showView("adminDashboard");
            hideAlert(document.getElementById("admin-doctor-alert"));
            await loadAdminDashboard();
        } else if (session.role === "DOCTOR") {
            showView("doctorDashboard");
            hideAlert(document.getElementById("doctor-slot-alert"));
            document.getElementById("doctor-welcome").textContent = `Welcome, ${session.name}`;
            document.getElementById("doctor-specialty-pill").textContent = session.specialization || "General";
            document.getElementById("doctor-initials-avatar").textContent = getInitials(session.name);
            document.getElementById("doctor-id-tag").textContent = `Staff ID: DOC-${String(session.userId || 1).padStart(3, "0")}`;
            await initDoctorDashboard();
        } else if (session.role === "PATIENT") {
            showView("patientDashboard");
            hideAlert(document.getElementById("patient-booking-alert"));
            document.getElementById("patient-welcome").textContent = `Welcome, ${session.name}`;
            document.getElementById("patient-initials-avatar").textContent = getInitials(session.name);
            document.getElementById("patient-id-badge").textContent = `PT-${String(session.userId || 1).padStart(4, "0")}`;
            await initPatientDashboard();
        }
    }

    // ---------------- Admin Dashboard ----------------
    async function loadAdminDashboard() {
        const [doctors, stats] = await Promise.all([
            apiRequest("/api/admin/doctors"),
            apiRequest("/api/admin/stats").catch(() => null),
        ]);
        adminDoctorsCache = doctors;
        adminStatsCache = stats;

        document.getElementById("admin-stat-doctors").textContent = String(doctors.length);
        const depts = stats?.departments || [...new Set(doctors.map((d) => d.specialization))].sort();
        document.getElementById("admin-stat-depts").textContent = String(depts.length);
        document.getElementById("admin-stat-depts-list").textContent =
            depts.length > 0 ? depts.join(", ") : "No departments added yet";

        const totalSlots = stats?.totalSlots ?? 0;
        const bookedSlots = stats?.bookedSlots ?? 0;
        document.getElementById("admin-stat-slots").textContent = String(totalSlots);
        document.getElementById("admin-stat-booked-note").textContent = `${bookedSlots} booked`;

        renderAdminFilterPills(depts, doctors.length);
        renderAdminDoctorsList();
    }

    function renderAdminFilterPills(depts, totalCount) {
        const bar = document.getElementById("admin-filter-bar");
        if (activeSpecialtyFilter && !depts.includes(activeSpecialtyFilter)) {
            activeSpecialtyFilter = "";
        }

        bar.innerHTML = '<span class="filter-label">FILTER:</span>';
        const allBtn = document.createElement("button");
        allBtn.type = "button";
        allBtn.className = `filter-pill ${activeSpecialtyFilter === "" ? "active" : ""}`;
        allBtn.textContent = `All (${totalCount})`;
        allBtn.addEventListener("click", () => {
            activeSpecialtyFilter = "";
            renderAdminFilterPills(depts, totalCount);
            renderAdminDoctorsList();
        });
        bar.appendChild(allBtn);

        depts.forEach((spec) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `filter-pill ${activeSpecialtyFilter === spec ? "active" : ""}`;
            btn.textContent = spec;
            btn.addEventListener("click", () => {
                activeSpecialtyFilter = spec;
                renderAdminFilterPills(depts, totalCount);
                renderAdminDoctorsList();
            });
            bar.appendChild(btn);
        });
    }

    function getSpecialtyBadgeClass(spec) {
        const lower = (spec || "").toLowerCase();
        if (lower.includes("heart") || lower.includes("cardio")) return "spec-pill-blue";
        if (lower.includes("skin") || lower.includes("derma")) return "spec-pill-sky";
        if (lower.includes("eye") || lower.includes("ophth")) return "spec-pill-green";
        return "spec-pill-slate";
    }

    function renderAdminDoctorsList() {
        const listEl = document.getElementById("admin-doctors-list");
        const emptyEl = document.getElementById("admin-doctors-empty");
        const countPill = document.getElementById("doctor-count-pill");
        const query = (document.getElementById("admin-doctor-search").value || "").trim().toLowerCase();

        const filtered = adminDoctorsCache.filter((doc) => {
            const matchesSpec = !activeSpecialtyFilter || doc.specialization === activeSpecialtyFilter;
            const matchesQuery =
                !query ||
                doc.name.toLowerCase().includes(query) ||
                doc.specialization.toLowerCase().includes(query) ||
                doc.gmail.toLowerCase().includes(query);
            return matchesSpec && matchesQuery;
        });

        countPill.textContent = `${adminDoctorsCache.length} Doctor${adminDoctorsCache.length === 1 ? "" : "s"} Listed`;

        if (filtered.length === 0) {
            listEl.innerHTML = "";
            emptyEl.classList.remove("hidden");
            emptyEl.textContent =
                adminDoctorsCache.length === 0
                    ? "No doctors added yet. Use the Add Doctors form to register specialists."
                    : "No doctors match the current search or filter.";
            return;
        }

        emptyEl.classList.add("hidden");
        listEl.innerHTML = "";
        const slotCounts = adminStatsCache?.doctorSlotCounts || {};

        filtered.forEach((doc, idx) => {
            const card = document.createElement("div");
            card.className = "doctor-row-card";

            const left = document.createElement("div");
            left.className = "doctor-row-left";

            const avatar = document.createElement("div");
            avatar.className = `doc-initials-sm ${idx % 2 === 1 ? "alt" : ""}`;
            avatar.textContent = getInitials(doc.name);
            const dot = document.createElement("span");
            dot.className = "status-dot-avatar";
            avatar.appendChild(dot);

            const info = document.createElement("div");
            const nameLine = document.createElement("div");
            nameLine.className = "doc-row-name-line";

            const nameSpan = document.createElement("span");
            nameSpan.className = "doc-row-name";
            nameSpan.textContent = doc.name;

            const specPill = document.createElement("span");
            specPill.className = `spec-pill ${getSpecialtyBadgeClass(doc.specialization)}`;
            specPill.textContent = doc.specialization;

            nameLine.append(nameSpan, specPill);

            const emailLine = document.createElement("div");
            emailLine.className = "doc-row-email";
            const mailIcon = document.createElement("img");
            mailIcon.src = "assets/admin/cf81d.svg";
            mailIcon.alt = "";
            mailIcon.width = 10;
            mailIcon.height = 10;
            const mailText = document.createElement("span");
            mailText.textContent = doc.gmail;
            emailLine.append(mailIcon, mailText);

            info.append(nameLine, emailLine);
            left.append(avatar, info);

            const right = document.createElement("div");
            right.className = "doctor-row-right";

            const slotsBadge = document.createElement("span");
            slotsBadge.className = "slots-wk-badge";
            const docSlotCount = slotCounts[String(doc.id)] ?? slotCounts[doc.id] ?? 0;
            slotsBadge.textContent = `${docSlotCount} Slot${docSlotCount === 1 ? "" : "s"}`;

            const removeBtn = document.createElement("button");
            removeBtn.type = "button";
            removeBtn.className = "btn-remove-doc";
            removeBtn.innerHTML = `<img src="assets/admin/90b74.svg" alt="" width="12" height="9"><span>Remove</span>`;
            removeBtn.addEventListener("click", () => handleRemoveDoctor(doc.id, doc.name));

            right.append(slotsBadge, removeBtn);
            card.append(left, right);
            listEl.appendChild(card);
        });
    }

    async function handleRemoveDoctor(doctorId, doctorName) {
        const alertEl = document.getElementById("admin-doctor-alert");
        try {
            await apiRequest(`/api/admin/doctors/${doctorId}`, { method: "DELETE" });
            showAlert(alertEl, `Removed ${doctorName} and their appointment slots.`, "success");
            await loadAdminDashboard();
        } catch (err) {
            showAlert(alertEl, err.message, "error");
        }
    }

    // ---------------- Doctor Dashboard ----------------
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
            // Fall back to canonical client list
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
        doctorSlotsCache = await apiRequest("/api/doctor/slots");
        const total = doctorSlotsCache.length;
        const bookedCount = doctorSlotsCache.filter((s) => s.booked).length;
        const openCount = total - bookedCount;
        const nextSlot = doctorSlotsCache.find((s) => s.booked) || doctorSlotsCache[0];

        document.getElementById("doc-stat-total").textContent = `${total} Window${total === 1 ? "" : "s"}`;
        document.getElementById("doc-stat-open").textContent = `${openCount} Available`;
        document.getElementById("doc-stat-booked").textContent = `${bookedCount} Booked`;
        document.getElementById("doc-stat-next").textContent = nextSlot ? nextSlot.timeSlot.split(" - ")[0] : "None";

        document.getElementById("doc-pill-avail").textContent = `${openCount} Available`;
        document.getElementById("doc-pill-booked").textContent = `${bookedCount} Booked`;

        renderDoctorSlotsTable();
    }

    function renderDoctorSlotsTable() {
        const tbody = document.getElementById("doctor-slots-tbody");
        const emptyEl = document.getElementById("doctor-slots-empty");
        const tableEl = document.getElementById("doctor-slots-table");

        const filtered = doctorSlotsCache.filter((s) => {
            if (activeDoctorFilter === "available") return !s.booked;
            if (activeDoctorFilter === "booked") return s.booked;
            return true;
        });

        if (filtered.length === 0) {
            tbody.innerHTML = "";
            tableEl.classList.add("hidden");
            emptyEl.classList.remove("hidden");
            return;
        }

        emptyEl.classList.add("hidden");
        tableEl.classList.remove("hidden");
        tbody.innerHTML = "";

        filtered.forEach((slot) => {
            const tr = document.createElement("tr");

            const tdDate = document.createElement("td");
            tdDate.innerHTML = `<div class="cell-date"><img src="assets/doctor/f1bb6.svg" alt="" width="12" height="13"><span>${escapeHtml(formatDisplayDate(slot.slotDate))}</span></div>`;

            const tdTime = document.createElement("td");
            tdTime.className = "cell-time";
            tdTime.textContent = slot.timeSlot;

            const tdStatus = document.createElement("td");
            const chip = document.createElement("span");
            chip.className = `status-chip ${slot.booked ? "status-chip-booked" : "status-chip-avail"}`;
            chip.innerHTML = `<span class="${slot.booked ? "dot-red-xs" : "dot-green-dark-xs"}"></span><span>${slot.booked ? "Booked" : "Available"}</span>`;
            tdStatus.appendChild(chip);

            const tdPatient = document.createElement("td");
            if (slot.booked) {
                const pName = slot.bookedByPatientName || "Registered Patient";
                const wrap = document.createElement("div");
                wrap.className = "patient-detail-with-rx";

                const mini = document.createElement("div");
                mini.className = "patient-mini-cell";
                mini.innerHTML = `<span class="patient-mini-avatar">${escapeHtml(getInitials(pName))}</span><strong>${escapeHtml(pName)}</strong>`;

                const rxBtn = document.createElement("button");
                rxBtn.type = "button";
                rxBtn.className = "btn-add-rx";
                const rxCount = Number(slot.prescriptionCount || 0);
                rxBtn.textContent = rxCount > 0 ? `+ Add Prescription (${rxCount})` : "+ Add Prescription";
                rxBtn.addEventListener("click", () => openPrescriptionModal(slot));

                wrap.append(mini, rxBtn);
                tdPatient.appendChild(wrap);
            } else {
                tdPatient.innerHTML = '<span class="awaiting-text">Awaiting Patient</span>';
            }

            const tdAction = document.createElement("td");
            tdAction.className = "text-right";
            if (!slot.booked) {
                const delBtn = document.createElement("button");
                delBtn.type = "button";
                delBtn.className = "btn-cancel-slot";
                delBtn.innerHTML = '<img src="assets/doctor/98bf5.svg" alt="" width="12" height="12"><span>Cancel Slot</span>';
                delBtn.addEventListener("click", () => handleDeleteDoctorSlot(slot.id));
                tdAction.appendChild(delBtn);
            } else {
                const locked = document.createElement("span");
                locked.className = "locked-label";
                locked.textContent = "Confirmed";
                tdAction.appendChild(locked);
            }

            tr.append(tdDate, tdTime, tdStatus, tdPatient, tdAction);
            tbody.appendChild(tr);
        });
    }

    async function handleDeleteDoctorSlot(slotId) {
        const alertEl = document.getElementById("doctor-slot-alert");
        try {
            await apiRequest(`/api/doctor/slots/${slotId}`, { method: "DELETE" });
            showAlert(alertEl, "Slot removed from schedule.", "success");
            await loadDoctorSlots();
        } catch (err) {
            showAlert(alertEl, err.message, "error");
        }
    }

    // ---------------- Doctor Prescription Modal ----------------
    function resetRxDoseSteppers() {
        rxDose.morning = 0;
        rxDose.afternoon = 0;
        rxDose.night = 0;
        renderRxDoseSteppers();
    }

    function renderRxDoseSteppers() {
        document.getElementById("rx-morning-val").textContent = String(rxDose.morning);
        document.getElementById("rx-afternoon-val").textContent = String(rxDose.afternoon);
        document.getElementById("rx-night-val").textContent = String(rxDose.night);

        const formatText = `( ${rxDose.morning} ${rxDose.afternoon} ${rxDose.night} )`;
        const preview = document.getElementById("rx-format-preview");
        preview.innerHTML = `
            <span>Schedule Format:</span>
            <strong class="rx-code-pill">${escapeHtml(formatText)}</strong>
            <span class="rx-format-explain">Morning: ${rxDose.morning} &middot; Afternoon: ${rxDose.afternoon} &middot; Night: ${rxDose.night}</span>
        `;
    }

    async function openPrescriptionModal(slot) {
        activeRxSlot = slot;
        hideAlert(document.getElementById("rx-modal-alert"));
        document.getElementById("form-add-prescription").reset();
        resetRxDoseSteppers();

        const patientName = slot.bookedByPatientName || "Registered Patient";
        document.getElementById("rx-modal-patient-summary").innerHTML = `
            <span>Patient: <strong>${escapeHtml(patientName)}</strong></span>
            <span>Visit: <strong>${escapeHtml(formatDisplayDate(slot.slotDate))}</strong> &middot; ${escapeHtml(slot.timeSlot)}</span>
        `;

        document.getElementById("prescription-modal").classList.remove("hidden");
        await loadSlotPrescriptions(slot.id);
    }

    async function loadSlotPrescriptions(slotId) {
        const listEl = document.getElementById("rx-modal-list");
        const emptyEl = document.getElementById("rx-modal-empty");
        const countEl = document.getElementById("rx-modal-count");

        const items = await apiRequest(`/api/doctor/slots/${slotId}/prescriptions`);
        countEl.textContent = `${items.length} Tablet${items.length === 1 ? "" : "s"}`;

        if (items.length === 0) {
            listEl.innerHTML = "";
            emptyEl.classList.remove("hidden");
            return;
        }

        emptyEl.classList.add("hidden");
        listEl.innerHTML = "";

        items.forEach((rx) => {
            const row = document.createElement("div");
            row.className = "rx-list-item";

            const main = document.createElement("div");
            main.className = "rx-item-main";
            main.innerHTML = `
                <div class="rx-item-title-row">
                    <span class="rx-med-name">${escapeHtml(rx.medicineName)}</span>
                    <span class="rx-code-pill">( ${escapeHtml(rx.scheduleFormat)} )</span>
                </div>
                <div class="rx-schedule-pills">
                    <span class="rx-slot-pill ${rx.morningCount > 0 ? "take" : "skip"}">Morning: ${rx.morningCount}</span>
                    <span class="rx-slot-pill ${rx.afternoonCount > 0 ? "take" : "skip"}">Afternoon: ${rx.afternoonCount}</span>
                    <span class="rx-slot-pill ${rx.nightCount > 0 ? "take" : "skip"}">Night: ${rx.nightCount}</span>
                </div>
                ${rx.notes ? `<div class="rx-meta-notes">Instructions: ${escapeHtml(rx.notes)}</div>` : ""}
            `;

            const delBtn = document.createElement("button");
            delBtn.type = "button";
            delBtn.className = "btn-cancel-slot";
            delBtn.textContent = "Remove";
            delBtn.addEventListener("click", async () => {
                const alertEl = document.getElementById("rx-modal-alert");
                try {
                    await apiRequest(`/api/doctor/prescriptions/${rx.id}`, { method: "DELETE" });
                    showAlert(alertEl, `Removed ${rx.medicineName}.`, "success");
                    await Promise.all([loadSlotPrescriptions(slotId), loadDoctorSlots()]);
                } catch (err) {
                    showAlert(alertEl, err.message, "error");
                }
            });

            row.append(main, delBtn);
            listEl.appendChild(row);
        });
    }

    // ---------------- Patient Dashboard ----------------
    async function initPatientDashboard() {
        await Promise.all([
            loadPatientSpecializations(),
            loadPatientPrescriptions(),
        ]);
        await loadPatientBookings();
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

        specHint.textContent = `${specs.length} specialist categor${specs.length === 1 ? "y" : "ies"} currently active.`;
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
        const availCountEl = document.getElementById("patient-avail-count");

        cachedAvailableSlots = [];
        availCountEl.textContent = "0 slots available";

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
        const availCountEl = document.getElementById("patient-avail-count");

        if (!specialization) {
            resetDateAndSlotSelects("-- Select Date --", "-- Select Time Slot --");
            return;
        }

        const schedule = await apiRequest(
            `/api/patient/available-slots?specialization=${encodeURIComponent(specialization)}`
        );
        cachedAvailableSlots = schedule.slots || [];
        availCountEl.textContent = `${cachedAvailableSlots.length} slot${cachedAvailableSlots.length === 1 ? "" : "s"} available`;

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
            opt.textContent = `${formatDisplayDate(dateStr)} (${dateStr})`;
            dateSelect.appendChild(opt);
        });
        dateSelect.disabled = false;

        dateSelect.value = schedule.availableDates[0];
        populateTimeSlotsForDate(schedule.availableDates[0]);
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
            `Selected Consultation: ${slot.doctorName} (${slot.specialization}) — ${formatDisplayDate(slot.slotDate)} | ${slot.timeSlot}`;
        previewEl.classList.remove("hidden");
        bookBtn.disabled = false;
    }

    async function loadPatientBookings() {
        const listEl = document.getElementById("patient-bookings-list");
        const emptyEl = document.getElementById("patient-bookings-empty");
        const countEl = document.getElementById("patient-booking-count");

        const bookings = await apiRequest("/api/patient/bookings");
        countEl.textContent = `Upcoming (${bookings.length})`;

        if (bookings.length === 0) {
            listEl.innerHTML = "";
            emptyEl.classList.remove("hidden");
            return;
        }

        emptyEl.classList.add("hidden");
        listEl.innerHTML = "";

        bookings.forEach((b) => {
            const card = document.createElement("div");
            card.className = "confirmed-appt-card";

            const left = document.createElement("div");
            left.className = "confirmed-appt-left";

            const avatar = document.createElement("div");
            avatar.className = "appt-doc-badge";
            avatar.textContent = getInitials(b.doctorName);
            const dot = document.createElement("span");
            dot.className = "status-dot-avatar";
            avatar.appendChild(dot);

            const details = document.createElement("div");
            details.innerHTML = `
                <div class="appt-title-line">
                    <h3>${escapeHtml(b.doctorName)}</h3>
                    <span class="spec-pill spec-pill-slate">${escapeHtml(b.specialization)}</span>
                </div>
                <div class="status-confirmed-pill">
                    <span class="dot-confirmed"></span>
                    <span>Confirmed</span>
                </div>
                <div class="appt-meta-line">
                    <img src="assets/patient/5fb1a.svg" alt="" width="12" height="13">
                    <strong>${escapeHtml(formatDisplayDate(b.slotDate))}</strong>
                </div>
                <div class="appt-meta-line">
                    <img src="assets/doctor/a064d.svg" alt="" width="13" height="13">
                    <span>${escapeHtml(b.timeSlot)} <small>(15-min consultation)</small></span>
                </div>
                <div class="appt-meta-line">
                    <img src="assets/patient/e6bdd.svg" alt="" width="11" height="13">
                    <span>OPD Consultation Suite &middot; Apex Health</span>
                </div>
            `;

            left.append(avatar, details);

            const actions = document.createElement("div");
            actions.className = "appt-actions";

            const slotRxCount = patientPrescriptionsCache.filter((rx) => rx.slotId === b.id).length;
            if (slotRxCount > 0) {
                const rxBadgeBtn = document.createElement("button");
                rxBadgeBtn.type = "button";
                rxBadgeBtn.className = "btn-white-action";
                rxBadgeBtn.textContent = `View Prescription (${slotRxCount})`;
                rxBadgeBtn.addEventListener("click", () => {
                    document.getElementById("patient-prescriptions-card").scrollIntoView({ behavior: "smooth" });
                });
                actions.appendChild(rxBadgeBtn);
            }

            const slipBtn = document.createElement("button");
            slipBtn.type = "button";
            slipBtn.className = "btn-white-action";
            slipBtn.innerHTML = '<img src="assets/patient/aede4.svg" alt="" width="13" height="13"><span>View Appointment Slip</span>';
            slipBtn.addEventListener("click", () => openReceiptModal(b));
            actions.appendChild(slipBtn);

            card.append(left, actions);
            listEl.appendChild(card);
        });
    }

    async function loadPatientPrescriptions() {
        const listEl = document.getElementById("patient-rx-list");
        const emptyEl = document.getElementById("patient-rx-empty");
        const countEl = document.getElementById("patient-rx-count");

        patientPrescriptionsCache = await apiRequest("/api/patient/prescriptions");
        countEl.textContent = `${patientPrescriptionsCache.length} Prescribed`;

        if (patientPrescriptionsCache.length === 0) {
            listEl.innerHTML = "";
            emptyEl.classList.remove("hidden");
            return;
        }

        emptyEl.classList.add("hidden");
        listEl.innerHTML = "";

        patientPrescriptionsCache.forEach((rx) => {
            const card = document.createElement("div");
            card.className = "patient-rx-card";

            card.innerHTML = `
                <div class="rx-item-main">
                    <div class="rx-item-title-row">
                        <span class="rx-med-name">${escapeHtml(rx.medicineName)}</span>
                        <span class="rx-code-pill">( ${escapeHtml(rx.scheduleFormat)} )</span>
                    </div>
                    <div class="rx-schedule-pills">
                        <span class="rx-slot-pill ${rx.morningCount > 0 ? "take" : "skip"}">Morning: ${rx.morningCount}</span>
                        <span class="rx-slot-pill ${rx.afternoonCount > 0 ? "take" : "skip"}">Afternoon: ${rx.afternoonCount}</span>
                        <span class="rx-slot-pill ${rx.nightCount > 0 ? "take" : "skip"}">Night: ${rx.nightCount}</span>
                    </div>
                    ${rx.notes ? `<div class="rx-meta-notes">Instructions: ${escapeHtml(rx.notes)}</div>` : ""}
                </div>
                <div class="rx-card-right">
                    <span class="rx-doctor-meta">Prescribed by ${escapeHtml(rx.doctorName)} (${escapeHtml(rx.specialization)})</span>
                    <span class="rx-date-meta">${escapeHtml(formatDisplayDate(rx.slotDate))} &middot; ${escapeHtml(rx.timeSlot)}</span>
                </div>
            `;
            listEl.appendChild(card);
        });
    }

    function openReceiptModal(booking) {
        const modal = document.getElementById("receipt-modal");
        const grid = document.getElementById("receipt-details");
        const confCode = `APX-2026-${String(booking.id).padStart(5, "0")}`;

        grid.innerHTML = `
            <div class="receipt-cell"><label>Confirmation Code</label><strong>${escapeHtml(confCode)}</strong></div>
            <div class="receipt-cell"><label>Patient</label><strong>${escapeHtml(currentSession?.name || "Patient")}</strong></div>
            <div class="receipt-cell"><label>Attending Doctor</label><strong>${escapeHtml(booking.doctorName)}</strong></div>
            <div class="receipt-cell"><label>Specialization</label><strong>${escapeHtml(booking.specialization)}</strong></div>
            <div class="receipt-cell"><label>Consultation Date</label><strong>${escapeHtml(formatDisplayDate(booking.slotDate))}</strong></div>
            <div class="receipt-cell"><label>15-Minute Slot</label><strong>${escapeHtml(booking.timeSlot)}</strong></div>
        `;
        modal.classList.remove("hidden");
    }

    function openInfoModal(title, body) {
        document.getElementById("info-modal-title").textContent = title;
        document.getElementById("info-modal-body").textContent = body;
        document.getElementById("info-modal").classList.remove("hidden");
    }

    function escapeHtml(text) {
        const div = document.createElement("div");
        div.textContent = text == null ? "" : String(text);
        return div.innerHTML;
    }

    // ---------------- Dual View Switcher & Password Helpers ----------------
    function setAuthMode(mode) {
        const grid = document.getElementById("user-auth-grid");
        const loginPane = document.getElementById("pane-user-login");
        const signupPane = document.getElementById("pane-patient-signup");

        const dualBtn = document.getElementById("mode-dual-btn");
        const loginBtn = document.getElementById("mode-login-btn");
        const signupBtn = document.getElementById("mode-signup-btn");

        dualBtn.classList.toggle("active", mode === "dual");
        loginBtn.classList.toggle("active", mode === "login");
        signupBtn.classList.toggle("active", mode === "signup");

        dualBtn.setAttribute("aria-selected", String(mode === "dual"));
        loginBtn.setAttribute("aria-selected", String(mode === "login"));
        signupBtn.setAttribute("aria-selected", String(mode === "signup"));

        grid.classList.toggle("single-pane", mode !== "dual");
        loginPane.classList.toggle("hidden", mode === "signup");
        signupPane.classList.toggle("hidden", mode === "login");
    }

    function updatePasswordStrength(pw) {
        const segs = [1, 2, 3, 4].map((n) => document.getElementById(`str-seg-${n}`));
        const label = document.getElementById("str-label");

        let score = 0;
        if (pw.length >= 4) score++;
        if (pw.length >= 8) score++;
        if (/[A-Z]/.test(pw) || /[0-9]/.test(pw)) score++;
        if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 12) score++;

        segs.forEach((seg, idx) => {
            seg.className = "strength-seg";
            if (idx < score) {
                seg.classList.add(score >= 3 ? "active-green" : "active-amber");
            }
        });

        label.textContent = pw.length === 0 ? "" : score >= 3 ? "Strong" : score === 2 ? "Good" : "Weak";
    }

    function syncSignupConfirmVisual() {
        const pw = document.getElementById("signup-password").value;
        const cpw = document.getElementById("signup-confirm-password").value;
        const wrap = document.getElementById("signup-confirm-wrap");
        const inlineErr = document.getElementById("signup-mismatch-inline");
        const statusLabel = document.getElementById("confirm-status-label");

        if (cpw.length > 0 && pw !== cpw) {
            wrap.classList.add("input-error-ring");
            inlineErr.classList.remove("hidden");
            statusLabel.textContent = "Mismatch alert";
            statusLabel.style.color = "#ba1a1a";
        } else {
            wrap.classList.remove("input-error-ring");
            inlineErr.classList.add("hidden");
            statusLabel.textContent = cpw.length > 0 && pw === cpw ? "Matched" : "Must match";
            statusLabel.style.color = cpw.length > 0 && pw === cpw ? "#005723" : "";
        }
    }

    // ---------------- Event Listeners ----------------
    document.getElementById("brand-home-trigger").addEventListener("click", async () => {
        if (!currentSession) {
            showView("landing");
            await loadLandingStats();
        }
    });

    document.getElementById("btn-go-admin-login").addEventListener("click", () => {
        document.getElementById("admin-login-alert").classList.add("hidden");
        document.getElementById("form-admin-login").reset();
        showView("adminLogin");
    });

    document.getElementById("btn-go-user-login").addEventListener("click", () => {
        hideAlert(document.getElementById("user-login-alert"));
        hideAlert(document.getElementById("user-signup-alert"));
        document.getElementById("form-user-login").reset();
        document.getElementById("form-patient-signup").reset();
        updatePasswordStrength("");
        syncSignupConfirmVisual();
        setAuthMode("dual");
        showView("userAuth");
    });

    document.querySelectorAll("[data-nav='landing']").forEach((btn) => {
        btn.addEventListener("click", async () => {
            showView("landing");
            await loadLandingStats();
        });
    });

    document.getElementById("mode-dual-btn").addEventListener("click", () => setAuthMode("dual"));
    document.getElementById("mode-login-btn").addEventListener("click", () => setAuthMode("login"));
    document.getElementById("mode-signup-btn").addEventListener("click", () => setAuthMode("signup"));

    document.getElementById("btn-jump-signup").addEventListener("click", () => {
        document.getElementById("signup-name").focus();
    });

    document.querySelectorAll(".role-toggle-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            document.querySelectorAll(".role-toggle-btn").forEach((b) => b.classList.remove("active"));
            btn.classList.add("active");
        });
    });

    document.querySelectorAll("[data-toggle-pw]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const targetId = btn.getAttribute("data-toggle-pw");
            const input = document.getElementById(targetId);
            if (input) {
                input.type = input.type === "password" ? "text" : "password";
            }
        });
    });

    document.querySelectorAll("[data-logout]").forEach((btn) => {
        btn.addEventListener("click", async () => {
            try {
                await apiRequest("/api/auth/logout", { method: "POST" });
            } catch {
                // Ignore logout errors
            }
            setToken(null);
            updateHeaderSession(null);
            showView("landing");
            await loadLandingStats();
        });
    });

    document.querySelectorAll(".side-nav-item").forEach((btn) => {
        btn.addEventListener("click", () => {
            const targetRole = btn.getAttribute("data-side-role");
            if (currentSession && currentSession.role !== targetRole) {
                openInfoModal(
                    "Role-Scoped Workspace",
                    `You are currently signed in as ${currentSession.role}. Log out first to switch into the ${targetRole} workspace.`
                );
            }
        });
    });

    // Admin Login Submit
    document.getElementById("form-admin-login").addEventListener("submit", async (e) => {
        e.preventDefault();
        const alertBox = document.getElementById("admin-login-alert");
        const alertTitle = document.getElementById("admin-login-alert-title");
        alertBox.classList.add("hidden");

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
            alertTitle.textContent = err.message;
            alertBox.classList.remove("hidden");
        }
    });

    // Unified Patient & Doctor Login Submit
    document.getElementById("form-user-login").addEventListener("submit", async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById("user-login-alert");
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

    // Patient Sign Up Live Password Checks & Submit
    document.getElementById("signup-password").addEventListener("input", (e) => {
        updatePasswordStrength(e.target.value);
        syncSignupConfirmVisual();
    });
    document.getElementById("signup-confirm-password").addEventListener("input", syncSignupConfirmVisual);

    document.getElementById("form-patient-signup").addEventListener("submit", async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById("user-signup-alert");
        hideAlert(alertEl);
        syncSignupConfirmVisual();

        const name = document.getElementById("signup-name").value;
        const gmail = document.getElementById("signup-gmail").value;
        const password = document.getElementById("signup-password").value;
        const confirmPassword = document.getElementById("signup-confirm-password").value;

        if (password !== confirmPassword) {
            document.getElementById("signup-confirm-wrap").classList.add("input-error-ring");
            document.getElementById("signup-mismatch-inline").classList.remove("hidden");
            showAlert(alertEl, "Password not matched", "error");
            return;
        }

        try {
            const res = await apiRequest("/api/auth/patient/signup", {
                method: "POST",
                body: { name, gmail, password, confirmPassword },
            });
            document.getElementById("form-patient-signup").reset();
            updatePasswordStrength("");
            syncSignupConfirmVisual();
            document.getElementById("user-login-name").value = res.name || name.trim();
            document.getElementById("user-login-password").value = "";
            showAlert(alertEl, res.message || "Patient account created! Log in on the left pane.", "success");
            showAlert(document.getElementById("user-login-alert"), "Account created! Sign in with your Name and Password.", "success");
        } catch (err) {
            showAlert(alertEl, err.message, "error");
        }
    });

    // Admin Add Doctor & Search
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
            await loadAdminDashboard();
        } catch (err) {
            showAlert(alertEl, err.message, "error");
        }
    });

    document.getElementById("admin-doctor-search").addEventListener("input", renderAdminDoctorsList);

    document.getElementById("btn-export-doctors-csv").addEventListener("click", () => {
        const rows = [["ID", "Doctor Name", "Gmail", "Specialization"]];
        adminDoctorsCache.forEach((d) => rows.push([d.id, d.name, d.gmail, d.specialization]));
        downloadCsv("registered-doctors.csv", rows);
    });

    // Doctor Slot Actions & Filters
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
            showAlert(alertEl, `Published ${timeSlot} on ${formatDisplayDate(slotDate)}.`, "success");
            await loadDoctorSlots();
        } catch (err) {
            showAlert(alertEl, err.message, "error");
        }
    });

    document.querySelectorAll("[data-doc-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            document.querySelectorAll("[data-doc-filter]").forEach((b) => b.classList.remove("active"));
            btn.classList.add("active");
            activeDoctorFilter = btn.getAttribute("data-doc-filter");
            renderDoctorSlotsTable();
        });
    });

    document.getElementById("btn-print-doctor-sheet").addEventListener("click", () => window.print());
    document.getElementById("btn-export-doctor-csv").addEventListener("click", () => {
        const rows = [["Date", "Time Slot", "Status", "Patient"]];
        doctorSlotsCache.forEach((s) =>
            rows.push([s.slotDate, s.timeSlot, s.booked ? "Booked" : "Available", s.bookedByPatientName || ""])
        );
        downloadCsv("doctor-schedule.csv", rows);
    });

    // Patient Dynamic Controls & Booking
    document.getElementById("patient-specialization").addEventListener("change", async (e) => {
        hideAlert(document.getElementById("patient-booking-alert"));
        try {
            await loadAvailableSlotsForSpecialization(e.target.value);
        } catch (err) {
            showAlert(document.getElementById("patient-booking-alert"), err.message, "error");
        }
    });

    document.getElementById("patient-slot-date").addEventListener("change", (e) => {
        populateTimeSlotsForDate(e.target.value);
    });

    document.getElementById("patient-time-slot").addEventListener("change", updateSelectedSlotPreview);

    document.getElementById("btn-patient-refresh").addEventListener("click", async () => {
        await Promise.all([loadPatientSpecializations(true), loadPatientPrescriptions()]);
        await loadPatientBookings();
    });

    // Doctor Prescription Modal Events
    document.querySelectorAll("[data-dose]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const period = btn.getAttribute("data-dose");
            const delta = Number(btn.getAttribute("data-delta"));
            rxDose[period] = Math.max(0, (rxDose[period] || 0) + delta);
            renderRxDoseSteppers();
        });
    });

    document.getElementById("form-add-prescription").addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!activeRxSlot) return;

        const alertEl = document.getElementById("rx-modal-alert");
        hideAlert(alertEl);

        const medicineName = document.getElementById("rx-medicine-name").value.trim();
        const notes = document.getElementById("rx-notes").value.trim();

        if (!medicineName) {
            showAlert(alertEl, "Please enter a tablet or medicine name.", "error");
            return;
        }
        if (rxDose.morning + rxDose.afternoon + rxDose.night === 0) {
            showAlert(alertEl, "Click + to add at least one tablet dose (Morning, Afternoon, or Night).", "error");
            return;
        }

        try {
            const added = await apiRequest(`/api/doctor/slots/${activeRxSlot.id}/prescriptions`, {
                method: "POST",
                body: {
                    medicineName,
                    morningCount: rxDose.morning,
                    afternoonCount: rxDose.afternoon,
                    nightCount: rxDose.night,
                    notes,
                },
            });
            document.getElementById("form-add-prescription").reset();
            resetRxDoseSteppers();
            showAlert(alertEl, `Prescribed ${added.medicineName} (${added.scheduleFormat}) to patient.`, "success");
            await Promise.all([loadSlotPrescriptions(activeRxSlot.id), loadDoctorSlots()]);
        } catch (err) {
            showAlert(alertEl, err.message, "error");
        }
    });

    document.getElementById("btn-close-rx").addEventListener("click", () => {
        document.getElementById("prescription-modal").classList.add("hidden");
    });
    document.getElementById("btn-done-rx").addEventListener("click", () => {
        document.getElementById("prescription-modal").classList.add("hidden");
    });

    document.getElementById("form-patient-book").addEventListener("submit", async (e) => {
        e.preventDefault();
        const alertEl = document.getElementById("patient-booking-alert");
        hideAlert(alertEl);

        const slotId = document.getElementById("patient-time-slot").value;
        if (!slotId) {
            showAlert(alertEl, "Please select an available date and 15-minute time slot.", "error");
            return;
        }

        try {
            const booked = await apiRequest(`/api/patient/book/${slotId}`, { method: "POST" });
            showAlert(
                alertEl,
                `Appointment booked with ${booked.doctorName} (${booked.specialization}) on ${formatDisplayDate(booked.slotDate)} at ${booked.timeSlot}.`,
                "success"
            );
            await Promise.all([loadPatientSpecializations(true), loadPatientBookings()]);
            openReceiptModal(booked);
        } catch (err) {
            showAlert(alertEl, err.message, "error");
            await loadPatientSpecializations(true);
        }
    });

    // Modals & Landing Top Nav Info
    document.getElementById("btn-close-receipt").addEventListener("click", () => {
        document.getElementById("receipt-modal").classList.add("hidden");
    });
    document.getElementById("btn-done-receipt").addEventListener("click", () => {
        document.getElementById("receipt-modal").classList.add("hidden");
    });
    document.getElementById("btn-print-receipt").addEventListener("click", () => window.print());

    document.getElementById("btn-close-info").addEventListener("click", () => {
        document.getElementById("info-modal").classList.add("hidden");
    });
    document.getElementById("btn-ok-info").addEventListener("click", () => {
        document.getElementById("info-modal").classList.add("hidden");
    });

    document.getElementById("btn-help-trigger").addEventListener("click", () => {
        openInfoModal(
            "Apex Health Portal Guide",
            "Select Admin Login to add or remove specialist doctors, or select Patient & Doctor Login to register as a patient, publish 15-minute slots as a doctor, or book open specialist consultations."
        );
    });
    document.getElementById("nav-services-btn").addEventListener("click", () => {
        openInfoModal(
            "Clinical Services",
            "Outpatient consultation scheduling runs daily from 9:00 AM to 6:00 PM in structured 15-minute clinical slots across registered hospital specialties."
        );
    });
    document.getElementById("nav-departments-btn").addEventListener("click", () => {
        openInfoModal(
            "Specialist Departments",
            "Departments appear dynamically in the Patient Portal as soon as the Hospital Administrator registers credentialed specialists (such as Heart, Skin, Liver, or Eyes)."
        );
    });
    document.getElementById("nav-contact-btn").addEventListener("click", () => {
        openInfoModal(
            "Emergency Contact & Triage",
            "24/7 Emergency Hotline: 911-APEX · Direct Inquiries: +1 (800) 555-CARE · Triage Desk Extension: 4099."
        );
    });

    function downloadCsv(filename, rows) {
        const csv = rows
            .map((row) => row.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
            .join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    }

    async function bootstrap() {
        const token = getToken();
        if (!token) {
            showView("landing");
            await loadLandingStats();
            return;
        }
        try {
            const session = await apiRequest("/api/auth/session");
            await enterDashboard(session);
        } catch {
            setToken(null);
            updateHeaderSession(null);
            showView("landing");
            await loadLandingStats();
        }
    }

    bootstrap();
})();
