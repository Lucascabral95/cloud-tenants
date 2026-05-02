package main

import (
	"log/slog"
	"os"

	"github.com/lucas/cloud-tenants/apps/project-service/internal/application"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	service := application.NewService()
	logger.Info("project service scaffold ready", slog.Bool("service_initialized", service != nil))
}
