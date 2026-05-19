package config

import "os"

type Config struct {
	ServiceName          string
	HTTPAddr             string
	InternalAPIToken     string
	AuthHTTPURL          string
	BillingHTTPURL       string
	SagaHTTPURL          string
	ProjectHTTPURL       string
	UsageHTTPURL         string
	AuditHTTPURL         string
	AuthGRPCAddr         string
	TenantGRPCAddr       string
	BillingGRPCAddr      string
	UsageGRPCAddr        string
	ProjectGRPCAddr      string
	AuditGRPCAddr        string
	OrchestratorGRPCAddr string
}

func Load() Config {
	return Config{
		ServiceName:          getenv("SERVICE_NAME", "gateway"),
		HTTPAddr:             getenv("GATEWAY_HTTP_ADDR", ":8080"),
		InternalAPIToken:     getenv("INTERNAL_API_TOKEN", ""),
		AuthHTTPURL:          getenv("AUTH_HTTP_URL", "http://localhost:3002"),
		BillingHTTPURL:       getenv("BILLING_HTTP_URL", "http://localhost:3003"),
		SagaHTTPURL:          getenv("SAGA_HTTP_URL", "http://localhost:3004"),
		ProjectHTTPURL:       getenv("PROJECT_HTTP_URL", "http://localhost:8084"),
		UsageHTTPURL:         getenv("USAGE_HTTP_URL", "http://localhost:8083"),
		AuditHTTPURL:         getenv("AUDIT_HTTP_URL", "http://localhost:8085"),
		AuthGRPCAddr:         getenv("AUTH_GRPC_ADDR", "localhost:50051"),
		TenantGRPCAddr:       getenv("TENANT_GRPC_ADDR", "localhost:50052"),
		BillingGRPCAddr:      getenv("BILLING_GRPC_ADDR", "localhost:50053"),
		UsageGRPCAddr:        getenv("USAGE_GRPC_ADDR", "localhost:50054"),
		ProjectGRPCAddr:      getenv("PROJECT_GRPC_ADDR", "localhost:50055"),
		AuditGRPCAddr:        getenv("AUDIT_GRPC_ADDR", "localhost:50056"),
		OrchestratorGRPCAddr: getenv("SAGA_GRPC_ADDR", "localhost:50057"),
	}
}

func getenv(key, fallback string) string {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}

	return value
}
