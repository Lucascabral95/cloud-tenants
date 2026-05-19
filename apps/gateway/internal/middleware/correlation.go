package middleware

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	stdhttp "net/http"
)

const correlationIDHeader = "X-Correlation-Id"

type correlationIDKey struct{}

func CorrelationID(next stdhttp.Handler) stdhttp.Handler {
	return stdhttp.HandlerFunc(func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		correlationID := r.Header.Get(correlationIDHeader)
		if correlationID == "" {
			correlationID = newCorrelationID()
		}

		ctx := context.WithValue(r.Context(), correlationIDKey{}, correlationID)
		w.Header().Set(correlationIDHeader, correlationID)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func CorrelationIDFromContext(ctx context.Context) string {
	value, ok := ctx.Value(correlationIDKey{}).(string)
	if !ok {
		return ""
	}

	return value
}

func CorrelationIDHeader() string {
	return correlationIDHeader
}

func newCorrelationID() string {
	var bytes [16]byte
	if _, err := rand.Read(bytes[:]); err != nil {
		return "correlation-id-unavailable"
	}

	return hex.EncodeToString(bytes[:])
}
