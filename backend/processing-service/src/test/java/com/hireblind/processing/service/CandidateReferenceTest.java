package com.hireblind.processing.service;

import org.junit.jupiter.api.Test;

import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertTrue;

class CandidateReferenceTest {

    @Test
    void labelIsAPrefixAndAnUnambiguousSixCharacterCode() {
        for (int i = 0; i < 200; i++) {
            assertTrue(CandidateReference.newLabel().matches("Candidate [2-9A-HJKMNP-Z]{6}"));
        }
    }

    @Test
    void labelsDoNotRepeatInPractice() {
        Set<String> labels = new HashSet<>();
        for (int i = 0; i < 2000; i++) {
            labels.add(CandidateReference.newLabel());
        }
        assertTrue(labels.size() > 1990);
    }
}
