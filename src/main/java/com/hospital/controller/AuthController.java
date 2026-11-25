package com.hospital.controller;

import com.hospital.dto.Dtos.AuthResponse;
import com.hospital.dto.Dtos.LoginRequest;
import com.hospital.dto.Dtos.PatientSignupRequest;
import com.hospital.service.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/admin/login")
    public AuthResponse adminLogin(@RequestBody LoginRequest request) {
        return authService.loginAdmin(request);
    }

    @PostMapping("/user/login")
    public AuthResponse userLogin(@RequestBody LoginRequest request) {
        return authService.loginUser(request);
    }

    @PostMapping("/patient/signup")
    public ResponseEntity<AuthResponse> patientSignup(@RequestBody PatientSignupRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(authService.registerPatient(request));
    }

    @GetMapping("/session")
    public AuthResponse sessionInfo(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader
    ) {
        return authService.getSessionInfo(authHeader, tokenHeader);
    }

    @PostMapping("/logout")
    public Map<String, String> logout(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "X-Auth-Token", required = false) String tokenHeader
    ) {
        authService.logout(authHeader, tokenHeader);
        return Map.of("message", "Logged out");
    }
}
