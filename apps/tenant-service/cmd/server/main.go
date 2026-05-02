package main

import (
	"log/slog"
	"os"

	"github.com/lucas/cloud-tenants/apps/tenant-service/internal/application"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	service := application.NewService()
	logger.Info("tenant service scaffold ready", slog.Bool("service_initialized", service != nil))
}
