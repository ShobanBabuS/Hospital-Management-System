package com.hospital.dto;

import java.util.List;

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
            String bookedByPatientName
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
}
