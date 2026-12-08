package com.hireblind.iam.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

@com.fasterxml.jackson.annotation.JsonIgnoreProperties(ignoreUnknown = true)
public record GoogleUserInfo(
    String email,
    String name,
    @JsonProperty("given_name") String givenName,
    @JsonProperty("family_name") String familyName,
    String picture,
    @JsonProperty("email_verified") Boolean emailVerified
) {}
