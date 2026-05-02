package security

import "errors"

type Claims struct {
	UserID   string
	TenantID string
	Roles    []string
}

var ErrTokenValidationNotConfigured = errors.New("jwt validation is not configured")

func ValidateAccessToken(_ string) (Claims, error) {
	return Claims{}, ErrTokenValidationNotConfigured
}
