package com.hireblind.processing.repository;

import com.hireblind.processing.entity.InterviewFeedback;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface InterviewFeedbackRepository extends JpaRepository<InterviewFeedback, UUID> {

    List<InterviewFeedback> findBySubmissionIdOrderByCreatedAtAsc(UUID submissionId);

    Optional<InterviewFeedback> findBySubmissionIdAndStageIdAndAuthorId(UUID submissionId, UUID stageId, UUID authorId);

    void deleteBySubmissionId(UUID submissionId);
}
