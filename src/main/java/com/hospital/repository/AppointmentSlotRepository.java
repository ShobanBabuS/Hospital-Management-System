package com.hospital.repository;

import com.hospital.entity.AppointmentSlot;
import com.hospital.entity.Patient;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.List;

public interface AppointmentSlotRepository extends JpaRepository<AppointmentSlot, Long> {

    @Query("SELECT s FROM AppointmentSlot s LEFT JOIN FETCH s.bookedByPatient p WHERE s.doctor.id = :doctorId ORDER BY s.slotDate ASC, s.slotIndex ASC")
    List<AppointmentSlot> findByDoctorIdWithPatient(@Param("doctorId") Long doctorId);

    boolean existsByDoctorIdAndSlotDateAndTimeSlot(Long doctorId, String slotDate, String timeSlot);

    @Modifying
    @Query("DELETE FROM AppointmentSlot s WHERE s.doctor.id = :doctorId")
    void deleteByDoctorId(@Param("doctorId") Long doctorId);

    @Query("SELECT s FROM AppointmentSlot s JOIN FETCH s.doctor d WHERE LOWER(d.specialization) = LOWER(:specialization) AND s.booked = false ORDER BY s.slotDate ASC, s.slotIndex ASC")
    List<AppointmentSlot> findAvailableBySpecialization(@Param("specialization") String specialization);

    @Query("SELECT s FROM AppointmentSlot s JOIN FETCH s.doctor d WHERE s.bookedByPatient.id = :patientId ORDER BY s.slotDate ASC, s.slotIndex ASC")
    List<AppointmentSlot> findBookedByPatientId(@Param("patientId") Long patientId);

    @Modifying
    @Query("UPDATE AppointmentSlot s SET s.booked = true, s.bookedByPatient = :patient, s.bookedAt = :bookedAt WHERE s.id = :slotId AND s.booked = false")
    int bookSlotAtomically(@Param("slotId") Long slotId, @Param("patient") Patient patient, @Param("bookedAt") LocalDateTime bookedAt);

    long countByBookedFalse();

    long countByBookedTrue();

    @Query("SELECT s.doctor.id, COUNT(s) FROM AppointmentSlot s GROUP BY s.doctor.id")
    List<Object[]> countSlotsByDoctor();
}
