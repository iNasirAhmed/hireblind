package com.hireblind.iam.controller;

import com.hireblind.iam.dto.TenantResponse;
import com.hireblind.iam.dto.UpdateTenantRequest;
import com.hireblind.iam.security.AuthenticatedUser;
import com.hireblind.iam.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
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

    /** Company profile changes are limited to ADMIN and above. */
    @PutMapping("/me")
    @PreAuthorize("hasRole('ADMIN')")
    public TenantResponse updateTenant(@AuthenticationPrincipal AuthenticatedUser user,
                                       @Valid @RequestBody UpdateTenantRequest request) {
        return authService.updateTenant(user.tenantId(), request);
    }
}
