package com.hospital.service;

import com.hospital.dto.Dtos.CreatePrescriptionRequest;
import com.hospital.dto.Dtos.CreateSlotRequest;
import com.hospital.dto.Dtos.DoctorSlotDto;
import com.hospital.dto.Dtos.PrescriptionDto;
import com.hospital.entity.AppointmentSlot;
import com.hospital.entity.Doctor;
import com.hospital.entity.Prescription;
import com.hospital.exception.ApiException;
import com.hospital.repository.AppointmentSlotRepository;
import com.hospital.repository.DoctorRepository;
import com.hospital.repository.PrescriptionRepository;
import com.hospital.util.TimeSlotCatalog;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class DoctorService {

    private final DoctorRepository doctorRepository;
    private final AppointmentSlotRepository slotRepository;
    private final PrescriptionRepository prescriptionRepository;

    public DoctorService(
            DoctorRepository doctorRepository,
            AppointmentSlotRepository slotRepository,
            PrescriptionRepository prescriptionRepository
    ) {
        this.doctorRepository = doctorRepository;
        this.slotRepository = slotRepository;
        this.prescriptionRepository = prescriptionRepository;
    }

    @Transactional(readOnly = true)
    public List<DoctorSlotDto> getDoctorSlots(Long doctorId) {
        verifyDoctorExists(doctorId);
        Map<Long, Long> rxCounts = new HashMap<>();
        for (Object[] row : prescriptionRepository.countByDoctorGroupedBySlot(doctorId)) {
            rxCounts.put((Long) row[0], (Long) row[1]);
        }

        return slotRepository.findByDoctorIdWithPatient(doctorId).stream()
                .map(s -> new DoctorSlotDto(
                        s.getId(),
                        s.getSlotDate(),
                        s.getTimeSlot(),
                        s.isBooked(),
                        s.isBooked() && s.getBookedByPatient() != null ? s.getBookedByPatient().getName() : null,
                        rxCounts.getOrDefault(s.getId(), 0L)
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
        return new DoctorSlotDto(saved.getId(), saved.getSlotDate(), saved.getTimeSlot(), false, null, 0L);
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

    @Transactional(readOnly = true)
    public List<PrescriptionDto> getSlotPrescriptions(Long doctorId, Long slotId) {
        verifyDoctorExists(doctorId);
        AppointmentSlot slot = slotRepository.findById(slotId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Slot not found"));

        if (!slot.getDoctor().getId().equals(doctorId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only view prescriptions for your own slots");
        }

        return prescriptionRepository.findBySlotIdDetailed(slotId).stream()
                .map(DoctorService::toPrescriptionDto)
                .toList();
    }

    @Transactional
    public PrescriptionDto addPrescription(Long doctorId, Long slotId, CreatePrescriptionRequest request) {
        Doctor doctor = verifyDoctorExists(doctorId);
        AppointmentSlot slot = slotRepository.findById(slotId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Slot not found"));

        if (!slot.getDoctor().getId().equals(doctorId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only prescribe for your own appointments");
        }
        if (!slot.isBooked() || slot.getBookedByPatient() == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Prescriptions can only be added for booked patient slots");
        }
        if (request == null || request.medicineName() == null || request.medicineName().trim().isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Tablet / medicine name is required");
        }

        int morning = request.morningCount();
        int afternoon = request.afternoonCount();
        int night = request.nightCount();
        if (morning < 0 || afternoon < 0 || night < 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Tablet quantities cannot be negative");
        }
        if (morning + afternoon + night == 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Add at least one tablet dose (Morning, Afternoon, or Night)");
        }

        String medicineName = request.medicineName().trim();
        String notes = request.notes() != null && !request.notes().trim().isEmpty()
                ? request.notes().trim()
                : null;

        Prescription saved = prescriptionRepository.save(new Prescription(
                slot,
                doctor,
                slot.getBookedByPatient(),
                medicineName,
                morning,
                afternoon,
                night,
                notes
        ));
        return toPrescriptionDto(saved);
    }

    @Transactional
    public void deletePrescription(Long doctorId, Long prescriptionId) {
        verifyDoctorExists(doctorId);
        Prescription rx = prescriptionRepository.findById(prescriptionId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Prescription not found"));

        if (!rx.getDoctor().getId().equals(doctorId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only delete your own prescriptions");
        }
        prescriptionRepository.delete(rx);
    }

    public static PrescriptionDto toPrescriptionDto(Prescription p) {
        return new PrescriptionDto(
                p.getId(),
                p.getSlot().getId(),
                p.getDoctor().getName(),
                p.getDoctor().getSpecialization(),
                p.getPatient().getName(),
                p.getSlot().getSlotDate(),
                p.getSlot().getTimeSlot(),
                p.getMedicineName(),
                p.getMorningCount(),
                p.getAfternoonCount(),
                p.getNightCount(),
                p.getScheduleFormat(),
                p.getNotes()
        );
    }

    private Doctor verifyDoctorExists(Long doctorId) {
        if (doctorId == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Doctor session invalid");
        }
        return doctorRepository.findById(doctorId)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Doctor account no longer exists"));
    }
}
