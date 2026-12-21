package com.hireblind.iam.repository;

import com.hireblind.iam.entity.SignInCode;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface SignInCodeRepository extends JpaRepository<SignInCode, UUID> {

    /** The newest code for a user: the only one that can still be used. */
    Optional<SignInCode> findFirstByUserIdOrderByCreatedAtDesc(UUID userId);

    long countByUserIdAndCreatedAtAfter(UUID userId, Instant since);

    /**
     * Records one guess against a code, as a single statement so that guesses sent at the same
     * moment cannot slip past the limit.
     *
     * @return 1 if the guess may be checked, 0 if the code is used up
     */
    @Modifying(flushAutomatically = true)
    @Query("""
            UPDATE SignInCode c SET c.attempts = c.attempts + 1
            WHERE c.id = :id AND c.attempts < :maxAttempts AND c.consumedAt IS NULL AND c.expiresAt > :now
            """)
    int recordAttempt(@Param("id") UUID id, @Param("maxAttempts") int maxAttempts, @Param("now") Instant now);

    /**
     * Marks a code as used.
     *
     * @return 1 for the request that used it, 0 for any other
     */
    @Modifying(flushAutomatically = true)
    @Query("UPDATE SignInCode c SET c.consumedAt = :now WHERE c.id = :id AND c.consumedAt IS NULL")
    int consume(@Param("id") UUID id, @Param("now") Instant now);

    @Modifying(flushAutomatically = true)
    @Query("DELETE FROM SignInCode c WHERE c.createdAt < :before")
    int deleteCreatedBefore(@Param("before") Instant before);
}
