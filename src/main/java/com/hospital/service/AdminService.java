package com.hospital.service;

import com.hospital.dto.Dtos.AddDoctorRequest;
import com.hospital.dto.Dtos.AdminStatsDto;
import com.hospital.dto.Dtos.DoctorDto;
import com.hospital.entity.Doctor;
import com.hospital.exception.ApiException;
import com.hospital.repository.AppointmentSlotRepository;
import com.hospital.repository.DoctorRepository;
import com.hospital.repository.PatientRepository;
import com.hospital.repository.PrescriptionRepository;
import com.hospital.repository.UserSessionRepository;
import com.hospital.util.PasswordUtil;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class AdminService {

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final DoctorRepository doctorRepository;
    private final PatientRepository patientRepository;
    private final AppointmentSlotRepository slotRepository;
    private final PrescriptionRepository prescriptionRepository;
    private final UserSessionRepository sessionRepository;

    public AdminService(
            DoctorRepository doctorRepository,
            PatientRepository patientRepository,
            AppointmentSlotRepository slotRepository,
            PrescriptionRepository prescriptionRepository,
            UserSessionRepository sessionRepository
    ) {
        this.doctorRepository = doctorRepository;
        this.patientRepository = patientRepository;
        this.slotRepository = slotRepository;
        this.prescriptionRepository = prescriptionRepository;
        this.sessionRepository = sessionRepository;
    }

    @Transactional(readOnly = true)
    public List<DoctorDto> listDoctors() {
        return doctorRepository.findAllByOrderByIdDesc().stream()
                .map(d -> new DoctorDto(d.getId(), d.getName(), d.getGmail(), d.getSpecialization()))
                .toList();
    }

    @Transactional(readOnly = true)
    public AdminStatsDto getStats() {
        long totalDoctors = doctorRepository.count();
        List<String> departments = doctorRepository.findDistinctSpecializations();
        long availableSlots = slotRepository.countByBookedFalse();
        long bookedSlots = slotRepository.countByBookedTrue();
        Map<Long, Long> doctorSlotCounts = new HashMap<>();
        for (Object[] row : slotRepository.countSlotsByDoctor()) {
            doctorSlotCounts.put((Long) row[0], (Long) row[1]);
        }
        return new AdminStatsDto(
                totalDoctors,
                departments.size(),
                departments,
                availableSlots + bookedSlots,
                availableSlots,
                bookedSlots,
                doctorSlotCounts
        );
    }

    @Transactional
    public DoctorDto addDoctor(AddDoctorRequest request) {
        if (request == null
                || isBlank(request.name())
                || isBlank(request.gmail())
                || isBlank(request.password())
                || isBlank(request.confirmPassword())
                || isBlank(request.specialization())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "All doctor fields are required");
        }

        String name = request.name().trim();
        String gmail = request.gmail().trim();
        String password = request.password();
        String confirmPassword = request.confirmPassword();
        String specialization = request.specialization().trim();

        if (!password.equals(confirmPassword)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Password not matched");
        }

        if (!EMAIL_PATTERN.matcher(gmail).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please enter a valid Gmail address");
        }

        if ("Hospital".equalsIgnoreCase(name)
                || doctorRepository.existsByName(name)
                || patientRepository.existsByName(name)) {
            throw new ApiException(HttpStatus.CONFLICT, "A user with this name already exists");
        }

        Doctor saved = doctorRepository.save(
                new Doctor(name, gmail, PasswordUtil.hash(password), specialization)
        );
        return new DoctorDto(saved.getId(), saved.getName(), saved.getGmail(), saved.getSpecialization());
    }

    @Transactional
    public void removeDoctor(Long doctorId) {
        Doctor doctor = doctorRepository.findById(doctorId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Doctor not found"));
        sessionRepository.deleteByRoleAndUserId("DOCTOR", doctorId);
        prescriptionRepository.deleteByDoctorId(doctorId);
        slotRepository.deleteByDoctorId(doctorId);
        doctorRepository.delete(doctor);
    }

    private static boolean isBlank(String s) {
        return s == null || s.trim().isEmpty();
    }
}
