package com.hospital.dto;

import java.util.List;
import java.util.Map;

public final class Dtos {

    private Dtos() {
    }

    public record LoginRequest(String name, String password) {
    }

    public record PatientSignupRequest(String name, String gmail, String password, String confirmPassword) {
    }

    public record AuthResponse(
            String token,
            String role,
            Long userId,
            String name,
            String specialization,
            String message
    ) {
    }

    public record AddDoctorRequest(
            String name,
            String gmail,
            String password,
            String confirmPassword,
            String specialization
    ) {
    }

    public record DoctorDto(
            Long id,
            String name,
            String gmail,
            String specialization
    ) {
    }

    public record CreateSlotRequest(String slotDate, String timeSlot) {
    }

    public record DoctorSlotDto(
            Long id,
            String slotDate,
            String timeSlot,
            boolean booked,
            String bookedByPatientName,
            long prescriptionCount
    ) {
    }

    public record CreatePrescriptionRequest(
            String medicineName,
            int morningCount,
            int afternoonCount,
            int nightCount,
            String notes
    ) {
    }

    public record PrescriptionDto(
            Long id,
            Long slotId,
            String doctorName,
            String specialization,
            String patientName,
            String slotDate,
            String timeSlot,
            String medicineName,
            int morningCount,
            int afternoonCount,
            int nightCount,
            String scheduleFormat,
            String notes
    ) {
    }

    public record AvailableSlotDto(
            Long id,
            Long doctorId,
            String doctorName,
            String specialization,
            String slotDate,
            String timeSlot
    ) {
    }

    public record AvailableScheduleResponse(
            String specialization,
            List<String> availableDates,
            List<AvailableSlotDto> slots
    ) {
    }

    public record PatientBookingDto(
            Long id,
            String doctorName,
            String specialization,
            String slotDate,
            String timeSlot
    ) {
    }

    public record AdminStatsDto(
            long totalDoctors,
            long totalDepartments,
            List<String> departments,
            long totalSlots,
            long availableSlots,
            long bookedSlots,
            Map<Long, Long> doctorSlotCounts
    ) {
    }

    public record PublicStatsDto(
            long totalDoctors,
            long totalDepartments,
            long availableSlots
    ) {
    }
}
