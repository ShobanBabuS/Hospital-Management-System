package com.hospital.repository;

import com.hospital.entity.Prescription;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface PrescriptionRepository extends JpaRepository<Prescription, Long> {

    @Query("SELECT p FROM Prescription p JOIN FETCH p.doctor JOIN FETCH p.patient JOIN FETCH p.slot WHERE p.slot.id = :slotId ORDER BY p.id ASC")
    List<Prescription> findBySlotIdDetailed(@Param("slotId") Long slotId);

    @Query("SELECT p FROM Prescription p JOIN FETCH p.doctor JOIN FETCH p.patient JOIN FETCH p.slot s WHERE p.patient.id = :patientId ORDER BY s.slotDate DESC, s.slotIndex ASC, p.id ASC")
    List<Prescription> findByPatientIdDetailed(@Param("patientId") Long patientId);

    @Query("SELECT p.slot.id, COUNT(p) FROM Prescription p WHERE p.doctor.id = :doctorId GROUP BY p.slot.id")
    List<Object[]> countByDoctorGroupedBySlot(@Param("doctorId") Long doctorId);

    @Modifying
    @Query("DELETE FROM Prescription p WHERE p.doctor.id = :doctorId")
    void deleteByDoctorId(@Param("doctorId") Long doctorId);
}
