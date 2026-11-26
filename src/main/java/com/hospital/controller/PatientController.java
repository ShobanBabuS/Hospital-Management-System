package com.hospital.controller;

import com.hospital.dto.Dtos.AvailableScheduleResponse;
import com.hospital.dto.Dtos.PatientBookingDto;
import com.hospital.dto.Dtos.PrescriptionDto;
import com.hospital.entity.UserSession;
import com.hospital.service.AuthService;
import com.hospital.service.PatientService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import java.util.List;

@RestController
@RequestMapping("/api/patient")
public class PatientController {

    private final AuthService authService;
    private final PatientService patientService;

    public PatientController(AuthService authService, PatientService patientService) {
        this.authService = authService;
        this.patientService = patientService;
    }

    @GetMapping("/specializations")
    public List<String> getSpecializations(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader
    ) {
        authService.requireRole(authHeader, tokenHeader, "PATIENT");
        return patientService.getAvailableSpecializations();
    }

    @GetMapping("/available-slots")
    public AvailableScheduleResponse getAvailableSlots(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader,
            @RequestParam String specialization
    ) {
        authService.requireRole(authHeader, tokenHeader, "PATIENT");
        return patientService.getAvailableSchedule(specialization);
    }

    @PostMapping("/book/{slotId}")
    public PatientBookingDto bookSlot(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader,
            @PathVariable Long slotId
    ) {
        UserSession session = authService.requireRole(authHeader, tokenHeader, "PATIENT");
        return patientService.bookSlot(session.getUserId(), slotId);
    }

    @GetMapping("/bookings")
    public List<PatientBookingDto> getMyBookings(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader
    ) {
        UserSession session = authService.requireRole(authHeader, tokenHeader, "PATIENT");
        return patientService.getMyBookings(session.getUserId());
    }

    @GetMapping("/prescriptions")
    public List<PrescriptionDto> getMyPrescriptions(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader
    ) {
        UserSession session = authService.requireRole(authHeader, tokenHeader, "PATIENT");
        return patientService.getMyPrescriptions(session.getUserId());
    }
}
