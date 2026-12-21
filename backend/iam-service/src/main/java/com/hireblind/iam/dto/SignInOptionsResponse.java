package com.hireblind.iam.dto;

import com.hireblind.iam.service.IdentityProviderClient.ProviderSummary;

import java.util.List;

/**
 * The ways of signing in, besides a password, that this installation offers.
 *
 * @param emailCode whether a one-time code can be emailed (needs outgoing email)
 * @param providers outside providers that are switched on, in display order
 */
public record SignInOptionsResponse(boolean emailCode, List<ProviderSummary> providers) {}
