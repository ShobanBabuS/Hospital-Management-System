package com.hospital.service;

import com.hospital.dto.Dtos.AvailableScheduleResponse;
import com.hospital.dto.Dtos.AvailableSlotDto;
import com.hospital.dto.Dtos.PatientBookingDto;
import com.hospital.dto.Dtos.PrescriptionDto;
import com.hospital.entity.AppointmentSlot;
import com.hospital.entity.Patient;
import com.hospital.exception.ApiException;
import com.hospital.repository.AppointmentSlotRepository;
import com.hospital.repository.DoctorRepository;
import com.hospital.repository.PatientRepository;
import com.hospital.repository.PrescriptionRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class PatientService {

    private final DoctorRepository doctorRepository;
    private final PatientRepository patientRepository;
    private final AppointmentSlotRepository slotRepository;
    private final PrescriptionRepository prescriptionRepository;

    public PatientService(
            DoctorRepository doctorRepository,
            PatientRepository patientRepository,
            AppointmentSlotRepository slotRepository,
            PrescriptionRepository prescriptionRepository
    ) {
        this.doctorRepository = doctorRepository;
        this.patientRepository = patientRepository;
        this.slotRepository = slotRepository;
        this.prescriptionRepository = prescriptionRepository;
    }

    @Transactional(readOnly = true)
    public List<String> getAvailableSpecializations() {
        return doctorRepository.findDistinctSpecializations();
    }

    @Transactional(readOnly = true)
    public AvailableScheduleResponse getAvailableSchedule(String specialization) {
        if (specialization == null || specialization.trim().isEmpty()) {
            return new AvailableScheduleResponse("", List.of(), List.of());
        }

        String trimmedSpec = specialization.trim();
        List<AppointmentSlot> rawSlots = slotRepository.findAvailableBySpecialization(trimmedSpec);

        List<AvailableSlotDto> slots = rawSlots.stream()
                .map(s -> new AvailableSlotDto(
                        s.getId(),
                        s.getDoctor().getId(),
                        s.getDoctor().getName(),
                        s.getDoctor().getSpecialization(),
                        s.getSlotDate(),
                        s.getTimeSlot()
                ))
                .toList();

        List<String> dates = slots.stream()
                .map(AvailableSlotDto::slotDate)
                .distinct()
                .toList();

        return new AvailableScheduleResponse(trimmedSpec, dates, slots);
    }

    @Transactional
    public PatientBookingDto bookSlot(Long patientId, Long slotId) {
        Patient patient = verifyPatientExists(patientId);

        AppointmentSlot slot = slotRepository.findById(slotId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Appointment slot not found"));

        int updatedRows = slotRepository.bookSlotAtomically(slotId, patient, LocalDateTime.now());
        if (updatedRows == 0) {
            throw new ApiException(HttpStatus.CONFLICT, "This slot has already been booked by another patient");
        }

        return new PatientBookingDto(
                slot.getId(),
                slot.getDoctor().getName(),
                slot.getDoctor().getSpecialization(),
                slot.getSlotDate(),
                slot.getTimeSlot()
        );
    }

    @Transactional(readOnly = true)
    public List<PatientBookingDto> getMyBookings(Long patientId) {
        verifyPatientExists(patientId);
        return slotRepository.findBookedByPatientId(patientId).stream()
                .map(s -> new PatientBookingDto(
                        s.getId(),
                        s.getDoctor().getName(),
                        s.getDoctor().getSpecialization(),
                        s.getSlotDate(),
                        s.getTimeSlot()
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PrescriptionDto> getMyPrescriptions(Long patientId) {
        verifyPatientExists(patientId);
        return prescriptionRepository.findByPatientIdDetailed(patientId).stream()
                .map(DoctorService::toPrescriptionDto)
                .toList();
    }

    private Patient verifyPatientExists(Long patientId) {
        if (patientId == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Patient session invalid");
        }
        return patientRepository.findById(patientId)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Patient account no longer exists"));
    }
}
