package config

import (
	"os"
	"strconv"
	"time"
)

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
	ProxyTimeout         time.Duration
	ReadTimeout          time.Duration
	WriteTimeout         time.Duration
	IdleTimeout          time.Duration
	ShutdownTimeout      time.Duration
	MaxInflightRequests  int
	RateLimitEnabled     bool
	RateLimitRPS         float64
	RateLimitBurst       int
	RateLimitCleanup     time.Duration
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
		ProxyTimeout:         getenvDuration("GATEWAY_PROXY_TIMEOUT_MS", 10*time.Second),
		ReadTimeout:          getenvDuration("GATEWAY_HTTP_READ_TIMEOUT_MS", 15*time.Second),
		WriteTimeout:         getenvDuration("GATEWAY_HTTP_WRITE_TIMEOUT_MS", 15*time.Second),
		IdleTimeout:          getenvDuration("GATEWAY_HTTP_IDLE_TIMEOUT_MS", 60*time.Second),
		ShutdownTimeout:      getenvDuration("GATEWAY_HTTP_SHUTDOWN_TIMEOUT_MS", 15*time.Second),
		MaxInflightRequests:  getenvInt("GATEWAY_MAX_INFLIGHT_REQUESTS", 200),
		RateLimitEnabled:     getenvBool("GATEWAY_RATE_LIMIT_ENABLED", true),
		RateLimitRPS:         getenvFloat("GATEWAY_RATE_LIMIT_REQUESTS_PER_SECOND", 25),
		RateLimitBurst:       getenvInt("GATEWAY_RATE_LIMIT_BURST", 50),
		RateLimitCleanup:     getenvDuration("GATEWAY_RATE_LIMIT_CLEANUP_INTERVAL_MS", 5*time.Minute),
	}
}

func getenv(key, fallback string) string {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}

	return value
}

func getenvInt(key string, fallback int) int {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}

	parsed, err := strconv.Atoi(value)
	if err != nil || parsed <= 0 {
		return fallback
	}

	return parsed
}

func getenvFloat(key string, fallback float64) float64 {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}

	parsed, err := strconv.ParseFloat(value, 64)
	if err != nil || parsed <= 0 {
		return fallback
	}

	return parsed
}

func getenvBool(key string, fallback bool) bool {
	value := os.Getenv(key)
	if value == "" {
		return fallback
	}

	parsed, err := strconv.ParseBool(value)
	if err != nil {
		return fallback
	}

	return parsed
}

func getenvDuration(key string, fallback time.Duration) time.Duration {
	milliseconds := getenvInt(key, int(fallback/time.Millisecond))
	return time.Duration(milliseconds) * time.Millisecond
}
