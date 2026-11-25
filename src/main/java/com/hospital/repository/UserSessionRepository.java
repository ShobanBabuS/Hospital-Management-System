package com.hospital.repository;

import com.hospital.entity.UserSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

public interface UserSessionRepository extends JpaRepository<UserSession, String> {

    Optional<UserSession> findByToken(String token);

    @Modifying
    @Query("DELETE FROM UserSession s WHERE s.token = :token")
    void deleteByToken(@Param("token") String token);

    @Modifying
    @Query("DELETE FROM UserSession s WHERE s.role = :role AND s.userId = :userId")
    void deleteByRoleAndUserId(@Param("role") String role, @Param("userId") Long userId);
}
