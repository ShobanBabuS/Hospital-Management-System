package com.hospital.controller;

import com.hospital.dto.Dtos.AddDoctorRequest;
import com.hospital.dto.Dtos.AdminStatsDto;
import com.hospital.dto.Dtos.DoctorDto;
import com.hospital.service.AdminService;
import com.hospital.service.AuthService;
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
@RequestMapping("/api/admin")
public class AdminController {

    private final AuthService authService;
    private final AdminService adminService;

    public AdminController(AuthService authService, AdminService adminService) {
        this.authService = authService;
        this.adminService = adminService;
    }

    @GetMapping("/doctors")
    public List<DoctorDto> listDoctors(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader
    ) {
        authService.requireRole(authHeader, tokenHeader, "ADMIN");
        return adminService.listDoctors();
    }

    @GetMapping("/stats")
    public AdminStatsDto getStats(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader
    ) {
        authService.requireRole(authHeader, tokenHeader, "ADMIN");
        return adminService.getStats();
    }

    @PostMapping("/doctors")
    public ResponseEntity<DoctorDto> addDoctor(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader,
            @RequestBody AddDoctorRequest request
    ) {
        authService.requireRole(authHeader, tokenHeader, "ADMIN");
        return ResponseEntity.status(HttpStatus.CREATED).body(adminService.addDoctor(request));
    }

    @DeleteMapping("/doctors/{doctorId}")
    public Map<String, String> removeDoctor(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader,
            @PathVariable Long doctorId
    ) {
        authService.requireRole(authHeader, tokenHeader, "ADMIN");
        adminService.removeDoctor(doctorId);
        return Map.of("message", "Doctor removed successfully");
    }
}
