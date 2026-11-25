package com.hospital.controller;

import com.hospital.dto.Dtos.PublicStatsDto;
import com.hospital.repository.AppointmentSlotRepository;
import com.hospital.repository.DoctorRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public")
public class PublicController {

    private final DoctorRepository doctorRepository;
    private final AppointmentSlotRepository slotRepository;

    public PublicController(DoctorRepository doctorRepository, AppointmentSlotRepository slotRepository) {
        this.doctorRepository = doctorRepository;
        this.slotRepository = slotRepository;
    }

    @GetMapping("/stats")
    public PublicStatsDto getPublicStats() {
        long doctors = doctorRepository.count();
        long departments = doctorRepository.findDistinctSpecializations().size();
        long openSlots = slotRepository.countByBookedFalse();
        return new PublicStatsDto(doctors, departments, openSlots);
    }
}
