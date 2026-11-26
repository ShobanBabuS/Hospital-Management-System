package com.hospital;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class HospitalApplicationTests {

    @DynamicPropertySource
    static void registerSqliteProperties(DynamicPropertyRegistry registry) throws Exception {
        Path dbFile = Path.of("build", "test-hospital.db").toAbsolutePath();
        Files.createDirectories(dbFile.getParent());
        Files.deleteIfExists(dbFile);
        Files.deleteIfExists(Path.of(dbFile + "-wal"));
        Files.deleteIfExists(Path.of(dbFile + "-shm"));
        registry.add("spring.datasource.url", () -> "jdbc:sqlite:" + dbFile);
    }

    @LocalServerPort
    private int port;

    @Autowired
    private ObjectMapper objectMapper;

    private final HttpClient http = HttpClient.newHttpClient();

    private String url(String path) {
        return "http://localhost:" + port + path;
    }

    private HttpResponse<String> get(String path, String token) throws Exception {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(url(path))).GET();
        if (token != null) {
            builder.header("X-Auth-Token", token);
        }
        return http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> post(String path, Object body, String token) throws Exception {
        String json = body == null ? "" : objectMapper.writeValueAsString(body);
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(url(path)))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json));
        if (token != null) {
            builder.header("X-Auth-Token", token);
        }
        return http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> delete(String path, String token) throws Exception {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(url(path))).DELETE();
        if (token != null) {
            builder.header("X-Auth-Token", token);
        }
        return http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }

    @Test
    void fullEndToEndHospitalWorkflow() throws Exception {
        // 1. Landing page served from static resources and public stats API
        HttpResponse<String> landing = get("/", null);
        assertThat(landing.statusCode()).isEqualTo(200);
        assertThat(landing.body()).contains("Admin Login").contains("Patient &amp; Doctor Login");

        HttpResponse<String> pubStats = get("/api/public/stats", null);
        assertThat(pubStats.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(pubStats.body()).get("totalDoctors").asInt()).isEqualTo(0);

        // 2. Admin login validation
        HttpResponse<String> badAdmin = post("/api/auth/admin/login",
                Map.of("name", "Hospital", "password", "wrong"), null);
        assertThat(badAdmin.statusCode()).isEqualTo(401);
        assertThat(objectMapper.readTree(badAdmin.body()).get("error").asString())
                .isEqualTo("Incorrect password or name");

        HttpResponse<String> adminLogin = post("/api/auth/admin/login",
                Map.of("name", "Hospital", "password", "Hospital"), null);
        assertThat(adminLogin.statusCode()).isEqualTo(200);
        String adminToken = objectMapper.readTree(adminLogin.body()).get("token").asString();
        assertThat(adminToken).isNotBlank();

        // 3. Admin adds doctors (including password mismatch guard)
        HttpResponse<String> mismatchDoc = post("/api/admin/doctors", Map.of(
                "name", "Dr. Mismatch",
                "gmail", "mismatch@gmail.com",
                "password", "pass123",
                "confirmPassword", "pass456",
                "specialization", "Skin"
        ), adminToken);
        assertThat(mismatchDoc.statusCode()).isEqualTo(400);
        assertThat(objectMapper.readTree(mismatchDoc.body()).get("error").asString())
                .isEqualTo("Password not matched");

        HttpResponse<String> docHeartRes = post("/api/admin/doctors", Map.of(
                "name", "Dr. Aarav",
                "gmail", "aarav@gmail.com",
                "password", "docpass1",
                "confirmPassword", "docpass1",
                "specialization", "Heart"
        ), adminToken);
        assertThat(docHeartRes.statusCode()).isEqualTo(201);

        HttpResponse<String> docSkinRes = post("/api/admin/doctors", Map.of(
                "name", "Dr. Meera",
                "gmail", "meera@gmail.com",
                "password", "docpass2",
                "confirmPassword", "docpass2",
                "specialization", "Skin"
        ), adminToken);
        assertThat(docSkinRes.statusCode()).isEqualTo(201);

        HttpResponse<String> docLiverRes = post("/api/admin/doctors", Map.of(
                "name", "Dr. Kabir",
                "gmail", "kabir@gmail.com",
                "password", "docpass3",
                "confirmPassword", "docpass3",
                "specialization", "Liver"
        ), adminToken);
        assertThat(docLiverRes.statusCode()).isEqualTo(201);
        long liverDoctorId = objectMapper.readTree(docLiverRes.body()).get("id").asLong();

        // 4. Patient signup validation and creation
        HttpResponse<String> badSignup = post("/api/auth/patient/signup", Map.of(
                "name", "Rohan",
                "gmail", "rohan@gmail.com",
                "password", "secret1",
                "confirmPassword", "secret2"
        ), null);
        assertThat(badSignup.statusCode()).isEqualTo(400);
        assertThat(objectMapper.readTree(badSignup.body()).get("error").asString())
                .isEqualTo("Password not matched");

        HttpResponse<String> signupP1 = post("/api/auth/patient/signup", Map.of(
                "name", "Rohan",
                "gmail", "rohan@gmail.com",
                "password", "secret1",
                "confirmPassword", "secret1"
        ), null);
        assertThat(signupP1.statusCode()).isEqualTo(201);

        HttpResponse<String> signupP2 = post("/api/auth/patient/signup", Map.of(
                "name", "Priya",
                "gmail", "priya@gmail.com",
                "password", "secret2",
                "confirmPassword", "secret2"
        ), null);
        assertThat(signupP2.statusCode()).isEqualTo(201);

        // 5. Unified Patient & Doctor Login
        HttpResponse<String> badUserLogin = post("/api/auth/user/login",
                Map.of("name", "Rohan", "password", "wrongpass"), null);
        assertThat(badUserLogin.statusCode()).isEqualTo(401);
        assertThat(objectMapper.readTree(badUserLogin.body()).get("error").asString())
                .isEqualTo("Incorrect password or name");

        HttpResponse<String> docLogin = post("/api/auth/user/login",
                Map.of("name", "Dr. Aarav", "password", "docpass1"), null);
        assertThat(docLogin.statusCode()).isEqualTo(200);
        JsonNode docSession = objectMapper.readTree(docLogin.body());
        assertThat(docSession.get("role").asString()).isEqualTo("DOCTOR");
        assertThat(docSession.get("specialization").asString()).isEqualTo("Heart");
        String doctorToken = docSession.get("token").asString();

        HttpResponse<String> liverDocLogin = post("/api/auth/user/login",
                Map.of("name", "Dr. Kabir", "password", "docpass3"), null);
        String liverDoctorToken = objectMapper.readTree(liverDocLogin.body()).get("token").asString();

        HttpResponse<String> p1Login = post("/api/auth/user/login",
                Map.of("name", "Rohan", "password", "secret1"), null);
        assertThat(p1Login.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(p1Login.body()).get("role").asString()).isEqualTo("PATIENT");
        String p1Token = objectMapper.readTree(p1Login.body()).get("token").asString();

        HttpResponse<String> p2Login = post("/api/auth/user/login",
                Map.of("name", "Priya", "password", "secret2"), null);
        String p2Token = objectMapper.readTree(p2Login.body()).get("token").asString();

        // 6. Doctor 15-minute slot catalog and publishing
        HttpResponse<String> catalogRes = get("/api/doctor/time-slots", doctorToken);
        assertThat(catalogRes.statusCode()).isEqualTo(200);
        JsonNode catalog = objectMapper.readTree(catalogRes.body());
        assertThat(catalog.size()).isEqualTo(36);
        assertThat(catalog.get(0).asString()).isEqualTo("9:00 AM - 9:15 AM");
        assertThat(catalog.get(35).asString()).isEqualTo("5:45 PM - 6:00 PM");

        HttpResponse<String> slot1Res = post("/api/doctor/slots", Map.of(
                "slotDate", "2026-12-10",
                "timeSlot", "9:00 AM - 9:15 AM"
        ), doctorToken);
        assertThat(slot1Res.statusCode()).isEqualTo(201);
        long slot1Id = objectMapper.readTree(slot1Res.body()).get("id").asLong();

        HttpResponse<String> slot2Res = post("/api/doctor/slots", Map.of(
                "slotDate", "2026-12-11",
                "timeSlot", "5:45 PM - 6:00 PM"
        ), doctorToken);
        assertThat(slot2Res.statusCode()).isEqualTo(201);

        // Liver doctor also publishes a slot (to test cascade removal later)
        HttpResponse<String> liverSlotRes = post("/api/doctor/slots", Map.of(
                "slotDate", "2026-12-12",
                "timeSlot", "10:00 AM - 10:15 AM"
        ), liverDoctorToken);
        assertThat(liverSlotRes.statusCode()).isEqualTo(201);
        long liverSlotId = objectMapper.readTree(liverSlotRes.body()).get("id").asLong();

        // 7. Patient dynamic specialist dropdown and exclusive slot booking
        HttpResponse<String> specsRes = get("/api/patient/specializations", p1Token);
        assertThat(specsRes.statusCode()).isEqualTo(200);
        JsonNode specs = objectMapper.readTree(specsRes.body());
        assertThat(specs.size()).isEqualTo(3);
        assertThat(specs.toString()).contains("Heart", "Liver", "Skin");

        HttpResponse<String> heartAvailBefore = get("/api/patient/available-slots?specialization=Heart", p1Token);
        assertThat(heartAvailBefore.statusCode()).isEqualTo(200);
        JsonNode beforeNode = objectMapper.readTree(heartAvailBefore.body());
        assertThat(beforeNode.get("availableDates").size()).isEqualTo(2);
        assertThat(beforeNode.get("slots").size()).isEqualTo(2);

        // Patient 1 books slot 1
        HttpResponse<String> bookRes = post("/api/patient/book/" + slot1Id, null, p1Token);
        assertThat(bookRes.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(bookRes.body()).get("doctorName").asString()).isEqualTo("Dr. Aarav");

        // Patient 2 cannot book the same slot
        HttpResponse<String> doubleBookRes = post("/api/patient/book/" + slot1Id, null, p2Token);
        assertThat(doubleBookRes.statusCode()).isEqualTo(409);

        // Booked slot and date disappear from available options
        HttpResponse<String> heartAvailAfter = get("/api/patient/available-slots?specialization=Heart", p2Token);
        JsonNode afterNode = objectMapper.readTree(heartAvailAfter.body());
        assertThat(afterNode.get("availableDates").size()).isEqualTo(1);
        assertThat(afterNode.get("availableDates").get(0).asString()).isEqualTo("2026-12-11");
        assertThat(afterNode.get("slots").size()).isEqualTo(1);

        // Doctor sees slot1 as booked by Rohan
        HttpResponse<String> doctorSlotsRes = get("/api/doctor/slots", doctorToken);
        JsonNode docSlots = objectMapper.readTree(doctorSlotsRes.body());
        assertThat(docSlots.get(0).get("booked").asBoolean()).isTrue();
        assertThat(docSlots.get(0).get("bookedByPatientName").asString()).isEqualTo("Rohan");
        assertThat(docSlots.get(1).get("booked").asBoolean()).isFalse();
        long unbookedSlotId = docSlots.get(1).get("id").asLong();

        // 7b. Doctor Prescription workflow (Morning / Afternoon / Night 1 0 1 format)
        // Reject prescription on unbooked slot and zero-dose 0 0 0
        HttpResponse<String> unbookedRx = post("/api/doctor/slots/" + unbookedSlotId + "/prescriptions", Map.of(
                "medicineName", "Paracetamol",
                "morningCount", 1,
                "afternoonCount", 0,
                "nightCount", 1,
                "notes", "After food"
        ), doctorToken);
        assertThat(unbookedRx.statusCode()).isEqualTo(400);

        HttpResponse<String> zeroDoseRx = post("/api/doctor/slots/" + slot1Id + "/prescriptions", Map.of(
                "medicineName", "Paracetamol",
                "morningCount", 0,
                "afternoonCount", 0,
                "nightCount", 0,
                "notes", ""
        ), doctorToken);
        assertThat(zeroDoseRx.statusCode()).isEqualTo(400);

        // Add multiple tablets for Patient 1's booked slot
        HttpResponse<String> rx1Res = post("/api/doctor/slots/" + slot1Id + "/prescriptions", Map.of(
                "medicineName", "Paracetamol 500mg",
                "morningCount", 1,
                "afternoonCount", 0,
                "nightCount", 1,
                "notes", "After food"
        ), doctorToken);
        assertThat(rx1Res.statusCode()).isEqualTo(201);
        JsonNode rx1Node = objectMapper.readTree(rx1Res.body());
        assertThat(rx1Node.get("scheduleFormat").asString()).isEqualTo("1 0 1");

        HttpResponse<String> rx2Res = post("/api/doctor/slots/" + slot1Id + "/prescriptions", Map.of(
                "medicineName", "Vitamin D3",
                "morningCount", 1,
                "afternoonCount", 1,
                "nightCount", 0,
                "notes", ""
        ), doctorToken);
        assertThat(rx2Res.statusCode()).isEqualTo(201);
        long rx2Id = objectMapper.readTree(rx2Res.body()).get("id").asLong();

        // Doctor slot list reflects prescriptionCount = 2
        JsonNode docSlotsWithRx = objectMapper.readTree(get("/api/doctor/slots", doctorToken).body());
        assertThat(docSlotsWithRx.get(0).get("prescriptionCount").asInt()).isEqualTo(2);

        // Patient 1 sees both prescriptions; Patient 2 sees none
        JsonNode p1RxList = objectMapper.readTree(get("/api/patient/prescriptions", p1Token).body());
        assertThat(p1RxList.size()).isEqualTo(2);
        assertThat(p1RxList.get(0).get("medicineName").asString()).isEqualTo("Paracetamol 500mg");
        assertThat(p1RxList.get(0).get("scheduleFormat").asString()).isEqualTo("1 0 1");
        assertThat(p1RxList.get(1).get("scheduleFormat").asString()).isEqualTo("1 1 0");

        JsonNode p2RxBefore = objectMapper.readTree(get("/api/patient/prescriptions", p2Token).body());
        assertThat(p2RxBefore.size()).isEqualTo(0);

        // Doctor removes second tablet -> Patient 1 sees 1 prescription remaining
        assertThat(delete("/api/doctor/prescriptions/" + rx2Id, doctorToken).statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(get("/api/patient/prescriptions", p1Token).body()).size()).isEqualTo(1);

        // Patient 2 books liver slot & receives prescription -> verify Admin removing doctor cascades prescriptions cleanly
        assertThat(post("/api/patient/book/" + liverSlotId, null, p2Token).statusCode()).isEqualTo(200);
        assertThat(post("/api/doctor/slots/" + liverSlotId + "/prescriptions", Map.of(
                "medicineName", "Ursodiol",
                "morningCount", 1,
                "afternoonCount", 0,
                "nightCount", 1,
                "notes", "Before sleep"
        ), liverDoctorToken).statusCode()).isEqualTo(201);

        // 8. Admin stats and removing Liver doctor -> removes doctor, slots & prescriptions and updates specializations
        HttpResponse<String> adminStatsRes = get("/api/admin/stats", adminToken);
        assertThat(adminStatsRes.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(adminStatsRes.body()).get("totalDoctors").asInt()).isEqualTo(3);

        HttpResponse<String> removeDocRes = delete("/api/admin/doctors/" + liverDoctorId, adminToken);
        assertThat(removeDocRes.statusCode()).isEqualTo(200);

        HttpResponse<String> specsAfterRemove = get("/api/patient/specializations", p1Token);
        assertThat(specsAfterRemove.body()).doesNotContain("Liver");
        assertThat(specsAfterRemove.body()).contains("Heart", "Skin");

        HttpResponse<String> liverSchedule = get("/api/patient/available-slots?specialization=Liver", p1Token);
        assertThat(objectMapper.readTree(liverSchedule.body()).get("slots").size()).isEqualTo(0);
    }
}
