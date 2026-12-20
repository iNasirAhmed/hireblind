package com.hireblind.processing.security;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class NarrativeNeutralizerTest {

    private final NarrativeNeutralizer neutralizer = new NarrativeNeutralizer();

    @Test
    void replacesGenderedPronounsAndKeepsCapitalisation() {
        assertEquals("Their background in microservices makes them highly qualified.",
                neutralizer.neutralize("Her background in microservices makes her highly qualified."));
        assertEquals("We would hire them.", neutralizer.neutralize("We would hire her."));
        assertEquals("They have led two teams. They are a strong fit.",
                neutralizer.neutralize("She has led two teams. He is a strong fit."));
        assertEquals("The candidate rated themselves highly and their work shows it.",
                neutralizer.neutralize("The candidate rated himself highly and his work shows it."));
    }

    @Test
    void removesHonorificsAndGenderNouns() {
        assertEquals("Sharma is an experienced candidate.", neutralizer.neutralize("Ms. Sharma is an experienced woman."));
    }

    @Test
    void leavesNeutralTextAndUnrelatedWordsAlone() {
        String neutral = "The candidate has six years of experience with Kafka and manages a shared cache.";
        assertEquals(neutral, neutralizer.neutralize(neutral));
        // Words that merely contain the letters "he", "she" or "her" are untouched.
        assertEquals("They refreshed the theme and cached the other shell.",
                neutralizer.neutralize("They refreshed the theme and cached the other shell."));
    }

    @Test
    void handlesNullAndBlank() {
        assertNull(neutralizer.neutralize(null));
        assertEquals("  ", neutralizer.neutralize("  "));
    }
}
