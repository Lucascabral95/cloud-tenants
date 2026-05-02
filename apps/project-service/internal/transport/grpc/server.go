package grpcserver

import "github.com/lucas/cloud-tenants/apps/project-service/internal/application"

type Server struct {
	service *application.Service
}

func NewServer(service *application.Service) *Server {
	return &Server{service: service}
}
