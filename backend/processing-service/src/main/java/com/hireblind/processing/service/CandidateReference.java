package com.hireblind.processing.service;

import java.security.SecureRandom;

/**
 * Generates the neutral reference a candidate is known by while their identity is hidden,
 * for example {@code Candidate 7F3K9Q}.
 *
 * <p>A short random code, like a booking reference: it carries no meaning, cannot hint at
 * anything about the person, and is easy to read out or search for. The alphabet omits
 * characters that are easily confused (0/O, 1/I/L).
 */
public final class CandidateReference {

    static final String ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    static final int CODE_LENGTH = 6;
    private static final String PREFIX = "Candidate ";
    private static final SecureRandom RANDOM = new SecureRandom();

    private CandidateReference() {
    }

    public static String newLabel() {
        StringBuilder code = new StringBuilder(CODE_LENGTH);
        for (int i = 0; i < CODE_LENGTH; i++) {
            code.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        }
        return PREFIX + code;
    }
}
