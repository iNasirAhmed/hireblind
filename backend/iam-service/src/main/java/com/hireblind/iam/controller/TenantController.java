package com.hireblind.iam.controller;

import com.hireblind.iam.dto.PublicTenantResponse;
import com.hireblind.iam.dto.TenantResponse;
import com.hireblind.iam.dto.UpdateTenantRequest;
import com.hireblind.iam.security.AuthenticatedUser;
import com.hireblind.iam.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/tenants")
public class TenantController {

    private final AuthService authService;

    public TenantController(AuthService authService) {
        this.authService = authService;
    }

    /** Public: the name of a company, by its slug or id, for its careers page. */
    @GetMapping("/public/{slugOrId}")
    public PublicTenantResponse getPublicTenant(@PathVariable String slugOrId) {
        return authService.getPublicTenant(slugOrId);
    }

    /** Any member may read their own company's profile. */
    @GetMapping("/me")
    public TenantResponse getTenant(@AuthenticationPrincipal AuthenticatedUser user) {
        return authService.getTenant(user.tenantId());
    }

    /** Company profile changes are limited to ADMIN and above. */
    @PutMapping("/me")
    @PreAuthorize("hasRole('ADMIN')")
    public TenantResponse updateTenant(@AuthenticationPrincipal AuthenticatedUser user,
                                       @Valid @RequestBody UpdateTenantRequest request) {
        return authService.updateTenant(user.tenantId(), request);
    }
}
