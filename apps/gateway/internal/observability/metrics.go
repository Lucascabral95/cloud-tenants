package observability

import (
	"fmt"
	stdhttp "net/http"
)

func MetricsHandler(serviceName string) stdhttp.Handler {
	return stdhttp.HandlerFunc(func(w stdhttp.ResponseWriter, _ *stdhttp.Request) {
		w.Header().Set("Content-Type", "text/plain; version=0.0.4")
		_, _ = fmt.Fprintf(w, "cloudtenants_service_info{service=%q} 1\n", serviceName)
	})
}
