package com.hospital.service;

import com.hospital.dto.Dtos.CreateSlotRequest;
import com.hospital.dto.Dtos.DoctorSlotDto;
import com.hospital.entity.AppointmentSlot;
import com.hospital.entity.Doctor;
import com.hospital.exception.ApiException;
import com.hospital.repository.AppointmentSlotRepository;
import com.hospital.repository.DoctorRepository;
import com.hospital.util.TimeSlotCatalog;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;

@Service
public class DoctorService {

    private final DoctorRepository doctorRepository;
    private final AppointmentSlotRepository slotRepository;

    public DoctorService(DoctorRepository doctorRepository, AppointmentSlotRepository slotRepository) {
        this.doctorRepository = doctorRepository;
        this.slotRepository = slotRepository;
    }

    @Transactional(readOnly = true)
    public List<DoctorSlotDto> getDoctorSlots(Long doctorId) {
        verifyDoctorExists(doctorId);
        return slotRepository.findByDoctorIdWithPatient(doctorId).stream()
                .map(s -> new DoctorSlotDto(
                        s.getId(),
                        s.getSlotDate(),
                        s.getTimeSlot(),
                        s.isBooked(),
                        s.isBooked() && s.getBookedByPatient() != null ? s.getBookedByPatient().getName() : null
                ))
                .toList();
    }

    @Transactional
    public DoctorSlotDto createSlot(Long doctorId, CreateSlotRequest request) {
        Doctor doctor = verifyDoctorExists(doctorId);

        if (request == null || request.slotDate() == null || request.timeSlot() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Date and time slot are required");
        }

        String dateStr = request.slotDate().trim();
        String timeSlot = request.timeSlot().trim();

        LocalDate parsedDate;
        try {
            parsedDate = LocalDate.parse(dateStr);
        } catch (DateTimeParseException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid date format. Expected YYYY-MM-DD");
        }
        String normalizedDate = parsedDate.toString();

        if (!TimeSlotCatalog.isValidSlot(timeSlot)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid 15-minute time slot selected");
        }

        if (slotRepository.existsByDoctorIdAndSlotDateAndTimeSlot(doctorId, normalizedDate, timeSlot)) {
            throw new ApiException(HttpStatus.CONFLICT, "This slot is already published for the selected date");
        }

        int slotIndex = TimeSlotCatalog.getSlotIndex(timeSlot);
        AppointmentSlot saved = slotRepository.save(
                new AppointmentSlot(doctor, normalizedDate, timeSlot, slotIndex)
        );
        return new DoctorSlotDto(saved.getId(), saved.getSlotDate(), saved.getTimeSlot(), false, null);
    }

    @Transactional
    public void deleteUnbookedSlot(Long doctorId, Long slotId) {
        verifyDoctorExists(doctorId);
        AppointmentSlot slot = slotRepository.findById(slotId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Slot not found"));

        if (!slot.getDoctor().getId().equals(doctorId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only remove your own slots");
        }
        if (slot.isBooked()) {
            throw new ApiException(HttpStatus.CONFLICT, "Cannot delete a slot that is already booked");
        }
        slotRepository.delete(slot);
    }

    private Doctor verifyDoctorExists(Long doctorId) {
        if (doctorId == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Doctor session invalid");
        }
        return doctorRepository.findById(doctorId)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Doctor account no longer exists"));
    }
}
