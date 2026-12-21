package com.hireblind.iam.dto;

/**
 * What signing in through an outside provider leads to: a session, or a request for the one
 * thing still missing before a new workspace can be created.
 */
public sealed interface SignInResult permits LoginResponse, RegistrationPrompt {}
