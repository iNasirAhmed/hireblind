package com.hireblind.processing.dto;

import java.util.UUID;

/** The interview step to move a candidate to; null means "interviews not started". */
public record MoveStageRequest(UUID stageId) {}
