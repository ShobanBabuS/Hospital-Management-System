package com.hospital.controller;

import com.hospital.dto.Dtos.CreatePrescriptionRequest;
import com.hospital.dto.Dtos.CreateSlotRequest;
import com.hospital.dto.Dtos.DoctorSlotDto;
import com.hospital.dto.Dtos.PrescriptionDto;
import com.hospital.entity.UserSession;
import com.hospital.service.AuthService;
import com.hospital.service.DoctorService;
import com.hospital.util.TimeSlotCatalog;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/doctor")
public class DoctorController {

    private final AuthService authService;
    private final DoctorService doctorService;

    public DoctorController(AuthService authService, DoctorService doctorService) {
        this.authService = authService;
        this.doctorService = doctorService;
    }

    @GetMapping("/time-slots")
    public List<String> getCanonicalTimeSlots() {
        return TimeSlotCatalog.getAllSlots();
    }

    @GetMapping("/slots")
    public List<DoctorSlotDto> getMySlots(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader
    ) {
        UserSession session = authService.requireRole(authHeader, tokenHeader, "DOCTOR");
        return doctorService.getDoctorSlots(session.getUserId());
    }

    @PostMapping("/slots")
    public ResponseEntity<DoctorSlotDto> publishSlot(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader,
            @RequestBody CreateSlotRequest request
    ) {
        UserSession session = authService.requireRole(authHeader, tokenHeader, "DOCTOR");
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(doctorService.createSlot(session.getUserId(), request));
    }

    @DeleteMapping("/slots/{slotId}")
    public Map<String, String> deleteSlot(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader,
            @PathVariable Long slotId
    ) {
        UserSession session = authService.requireRole(authHeader, tokenHeader, "DOCTOR");
        doctorService.deleteUnbookedSlot(session.getUserId(), slotId);
        return Map.of("message", "Slot deleted");
    }

    @GetMapping("/slots/{slotId}/prescriptions")
    public List<PrescriptionDto> getSlotPrescriptions(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader,
            @PathVariable Long slotId
    ) {
        UserSession session = authService.requireRole(authHeader, tokenHeader, "DOCTOR");
        return doctorService.getSlotPrescriptions(session.getUserId(), slotId);
    }

    @PostMapping("/slots/{slotId}/prescriptions")
    public ResponseEntity<PrescriptionDto> addPrescription(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader,
            @PathVariable Long slotId,
            @RequestBody CreatePrescriptionRequest request
    ) {
        UserSession session = authService.requireRole(authHeader, tokenHeader, "DOCTOR");
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(doctorService.addPrescription(session.getUserId(), slotId, request));
    }

    @DeleteMapping("/prescriptions/{prescriptionId}")
    public Map<String, String> deletePrescription(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader,
            @PathVariable Long prescriptionId
    ) {
        UserSession session = authService.requireRole(authHeader, tokenHeader, "DOCTOR");
        doctorService.deletePrescription(session.getUserId(), prescriptionId);
        return Map.of("message", "Prescription deleted");
    }
}
