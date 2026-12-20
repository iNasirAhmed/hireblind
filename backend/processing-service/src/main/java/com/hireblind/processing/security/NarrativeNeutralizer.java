package com.hireblind.processing.security;

import org.springframework.stereotype.Component;

import java.util.List;
import java.util.function.Function;
import java.util.regex.MatchResult;
import java.util.regex.Pattern;

/**
 * Removes gendered wording from model-written narrative text (summaries, assessments).
 *
 * <p>Reviewers read these fields while the candidate's identity is still hidden, so a stray
 * "she" or "Mr." would reveal gender before any deliberate reveal. The prompt asks the model
 * to write neutrally; this is the enforcement, because a prompt is a request, not a guarantee.
 */
@Component
public class NarrativeNeutralizer {

    private record Rule(Pattern pattern, String replacement) {}

    private static final List<Rule> RULES = List.of(
            rule("\\b(?:himself|herself)\\b", "themselves"),
            rule("\\b(?:he|she) is\\b", "they are"),
            rule("\\b(?:he|she) was\\b", "they were"),
            rule("\\b(?:he|she) has\\b", "they have"),
            rule("\\b(?:he|she) does\\b", "they do"),
            rule("\\b(?:he|she)'s\\b", "they are"),
            rule("\\b(?:he|she)\\b", "they"),
            rule("\\bhim\\b", "them"),
            // "her" as an object ("makes her highly qualified") rather than a possessive ("her work").
            rule("\\bher\\b(?=\\s+(?:highly|very|well|to|as|for|in|on|at|with|a|an|the|and|but|or|when|because|if|from|by)\\b|\\s*[.,;:!?]|\\s*$)", "them"),
            rule("\\b(?:his|hers|her)\\b", "their"),
            rule("\\b(?:mr|mrs|ms|miss)\\.?\\s+", ""),
            rule("\\b(?:gentleman|lady|man|woman|male|female)\\b", "candidate")
    );

    private static Rule rule(String regex, String replacement) {
        return new Rule(Pattern.compile(regex, Pattern.CASE_INSENSITIVE), replacement);
    }

    /** @return the text with gendered wording replaced; {@code null} and blank input are returned unchanged */
    public String neutralize(String text) {
        if (text == null || text.isBlank()) {
            return text;
        }
        String result = text;
        for (Rule rule : RULES) {
            result = rule.pattern().matcher(result).replaceAll(matchCase(rule.replacement()));
        }
        return result;
    }

    /** Keeps sentence capitalisation: "She has" becomes "They have", not "they have". */
    private static Function<MatchResult, String> matchCase(String replacement) {
        return match -> {
            String original = match.group();
            boolean capitalised = !original.isEmpty() && Character.isUpperCase(original.charAt(0)) && !replacement.isEmpty();
            return capitalised ? Character.toUpperCase(replacement.charAt(0)) + replacement.substring(1) : replacement;
        };
    }
}
