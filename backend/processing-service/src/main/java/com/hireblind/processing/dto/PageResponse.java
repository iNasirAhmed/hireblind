package com.hireblind.processing.dto;

import java.util.List;

/** One page of a longer list. */
public record PageResponse<T>(List<T> items, long total, int page, int size) {}
