package com.hospital.util;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Canonical 15-minute appointment time slots from 9:00 AM to 6:00 PM.
 */
public final class TimeSlotCatalog {

    private static final DateTimeFormatter SLOT_TIME_FORMAT =
            DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH);

    private static final List<String> ALL_SLOTS;
    private static final Map<String, Integer> SLOT_ORDER;

    static {
        List<String> slots = new ArrayList<>(36);
        Map<String, Integer> orderMap = new LinkedHashMap<>(36);

        LocalTime start = LocalTime.of(9, 0);
        LocalTime end = LocalTime.of(18, 0);

        int index = 0;
        for (LocalTime current = start; current.isBefore(end); current = current.plusMinutes(15)) {
            LocalTime next = current.plusMinutes(15);
            String label = current.format(SLOT_TIME_FORMAT) + " - " + next.format(SLOT_TIME_FORMAT);
            slots.add(label);
            orderMap.put(label, index++);
        }

        ALL_SLOTS = Collections.unmodifiableList(slots);
        SLOT_ORDER = Collections.unmodifiableMap(orderMap);
    }

    private TimeSlotCatalog() {
    }

    public static List<String> getAllSlots() {
        return ALL_SLOTS;
    }

    public static boolean isValidSlot(String slotLabel) {
        return slotLabel != null && SLOT_ORDER.containsKey(slotLabel);
    }

    public static int getSlotIndex(String slotLabel) {
        Integer idx = SLOT_ORDER.get(slotLabel);
        if (idx == null) {
            throw new IllegalArgumentException("Invalid 15-minute time slot: " + slotLabel);
        }
        return idx;
    }
}
