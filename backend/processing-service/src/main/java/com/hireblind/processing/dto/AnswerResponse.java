package com.hireblind.processing.dto;

import java.util.UUID;

/** A candidate's answer to one of the job's application questions. */
public record AnswerResponse(UUID questionId, String answerText) {}
