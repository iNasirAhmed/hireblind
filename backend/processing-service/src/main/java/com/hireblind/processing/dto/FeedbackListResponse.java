package com.hireblind.processing.dto;

import java.util.List;

/**
 * Interview feedback for one candidate. An interviewer does not see colleagues' feedback for a
 * step until they have given their own; {@code hiddenCount} says how many are being withheld.
 */
public record FeedbackListResponse(List<InterviewFeedbackDto> items, int hiddenCount) {}
