package com.hospital.service;

import com.hospital.dto.Dtos.AuthResponse;
import com.hospital.dto.Dtos.LoginRequest;
import com.hospital.dto.Dtos.PatientSignupRequest;
import com.hospital.entity.Doctor;
import com.hospital.entity.Patient;
import com.hospital.entity.UserSession;
import com.hospital.exception.ApiException;
import com.hospital.repository.DoctorRepository;
import com.hospital.repository.PatientRepository;
import com.hospital.repository.UserSessionRepository;
import com.hospital.util.PasswordUtil;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class AuthService {

    // Hardcoded Admin credentials per specification
    private static final String ADMIN_NAME = "Hospital";
    private static final String ADMIN_PASSWORD = "Hospital";
    private static final String INVALID_CREDENTIALS_MSG = "Incorrect password or name";
    private static final String PASSWORD_MISMATCH_MSG = "Password not matched";
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final DoctorRepository doctorRepository;
    private final PatientRepository patientRepository;
    private final UserSessionRepository sessionRepository;

    public AuthService(
            DoctorRepository doctorRepository,
            PatientRepository patientRepository,
            UserSessionRepository sessionRepository
    ) {
        this.doctorRepository = doctorRepository;
        this.patientRepository = patientRepository;
        this.sessionRepository = sessionRepository;
    }

    @Transactional
    public AuthResponse loginAdmin(LoginRequest request) {
        if (request == null || request.name() == null || request.password() == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, INVALID_CREDENTIALS_MSG);
        }

        if (!ADMIN_NAME.equals(request.name().trim()) || !ADMIN_PASSWORD.equals(request.password())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, INVALID_CREDENTIALS_MSG);
        }

        String token = createSession("ADMIN", null, ADMIN_NAME);
        return new AuthResponse(token, "ADMIN", null, ADMIN_NAME, null, "Admin login successful");
    }

    @Transactional
    public AuthResponse loginUser(LoginRequest request) {
        if (request == null || isBlank(request.name()) || isBlank(request.password())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, INVALID_CREDENTIALS_MSG);
        }

        String trimmedName = request.name().trim();
        String rawPassword = request.password();

        Optional<Doctor> doctorOpt = doctorRepository.findByName(trimmedName);
        if (doctorOpt.isPresent()) {
            Doctor doctor = doctorOpt.get();
            if (PasswordUtil.matches(rawPassword, doctor.getPasswordHash())) {
                String token = createSession("DOCTOR", doctor.getId(), doctor.getName());
                return new AuthResponse(
                        token,
                        "DOCTOR",
                        doctor.getId(),
                        doctor.getName(),
                        doctor.getSpecialization(),
                        "Doctor login successful"
                );
            }
            throw new ApiException(HttpStatus.UNAUTHORIZED, INVALID_CREDENTIALS_MSG);
        }

        Optional<Patient> patientOpt = patientRepository.findByName(trimmedName);
        if (patientOpt.isPresent()) {
            Patient patient = patientOpt.get();
            if (PasswordUtil.matches(rawPassword, patient.getPasswordHash())) {
                String token = createSession("PATIENT", patient.getId(), patient.getName());
                return new AuthResponse(
                        token,
                        "PATIENT",
                        patient.getId(),
                        patient.getName(),
                        null,
                        "Patient login successful"
                );
            }
            throw new ApiException(HttpStatus.UNAUTHORIZED, INVALID_CREDENTIALS_MSG);
        }

        throw new ApiException(HttpStatus.UNAUTHORIZED, INVALID_CREDENTIALS_MSG);
    }

    @Transactional
    public AuthResponse registerPatient(PatientSignupRequest request) {
        if (request == null
                || isBlank(request.name())
                || isBlank(request.gmail())
                || isBlank(request.password())
                || isBlank(request.confirmPassword())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "All four fields are required");
        }

        String name = request.name().trim();
        String gmail = request.gmail().trim();
        String password = request.password();
        String confirmPassword = request.confirmPassword();

        if (!password.equals(confirmPassword)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, PASSWORD_MISMATCH_MSG);
        }

        if (!EMAIL_PATTERN.matcher(gmail).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please enter a valid Gmail address");
        }

        if (ADMIN_NAME.equalsIgnoreCase(name)
                || doctorRepository.existsByName(name)
                || patientRepository.existsByName(name)) {
            throw new ApiException(HttpStatus.CONFLICT, "User name is already taken");
        }

        Patient saved = patientRepository.save(new Patient(name, gmail, PasswordUtil.hash(password)));
        return new AuthResponse(
                null,
                "PATIENT",
                saved.getId(),
                saved.getName(),
                null,
                "Patient registered successfully. Please log in."
        );
    }

    @Transactional
    public void logout(String authHeader, String tokenHeader) {
        String token = extractToken(authHeader, tokenHeader);
        if (token != null) {
            sessionRepository.deleteByToken(token);
        }
    }

    public UserSession requireRole(String authHeader, String tokenHeader, String expectedRole) {
        String token = extractToken(authHeader, tokenHeader);
        if (token == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        UserSession session = sessionRepository.findByToken(token)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Session expired or invalid"));
        if (!expectedRole.equals(session.getRole())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Access denied for role " + session.getRole());
        }
        return session;
    }

    public AuthResponse getSessionInfo(String authHeader, String tokenHeader) {
        String token = extractToken(authHeader, tokenHeader);
        if (token == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        UserSession session = sessionRepository.findByToken(token)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Session expired or invalid"));

        String specialization = null;
        if ("DOCTOR".equals(session.getRole())) {
            Doctor doctor = doctorRepository.findById(session.getUserId())
                    .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Doctor account no longer exists"));
            specialization = doctor.getSpecialization();
        } else if ("PATIENT".equals(session.getRole())) {
            patientRepository.findById(session.getUserId())
                    .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Patient account no longer exists"));
        }

        return new AuthResponse(
                session.getToken(),
                session.getRole(),
                session.getUserId(),
                session.getUsername(),
                specialization,
                "Session valid"
        );
    }

    private String createSession(String role, Long userId, String username) {
        String token = UUID.randomUUID().toString();
        sessionRepository.save(new UserSession(token, role, userId, username));
        return token;
    }

    private String extractToken(String authHeader, String tokenHeader) {
        if (!isBlank(tokenHeader)) {
            return tokenHeader.trim();
        }
        if (!isBlank(authHeader) && authHeader.startsWith("Bearer ")) {
            String candidate = authHeader.substring(7).trim();
            return candidate.isEmpty() ? null : candidate;
        }
        return null;
    }

    private static boolean isBlank(String s) {
        return s == null || s.trim().isEmpty();
    }
}
