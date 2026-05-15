package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"syscall"

	"github.com/lucas/cloud-tenants/apps/gateway/internal/config"
	httpserver "github.com/lucas/cloud-tenants/apps/gateway/internal/http"
)

// @title CloudTenants Gateway API
// @version 0.1.0
// @description Public REST API exposed by the CloudTenants API Gateway.
// @BasePath /api/v1
// @schemes http https
// @securityDefinitions.apikey BearerAuth
// @in header
// @name Authorization
func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	cfg := config.Load()

	server := httpserver.NewServer(cfg, logger)
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	if err := server.Run(ctx); err != nil {
		logger.Error("gateway stopped with error", slog.String("error", err.Error()))
		os.Exit(1)
	}
}
