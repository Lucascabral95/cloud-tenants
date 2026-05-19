package middleware

import (
	"encoding/json"
	"net"
	stdhttp "net/http"
	"strings"
	"sync"
	"time"
)

type TrafficController struct {
	enabled         bool
	ratePerSecond   float64
	burst           float64
	cleanupInterval time.Duration
	maxInflight     int
	bucketsMu       sync.Mutex
	buckets         map[string]*tokenBucket
	inflight        chan struct{}
}

type tokenBucket struct {
	tokens     float64
	lastRefill time.Time
	lastSeen   time.Time
}

func NewTrafficController(enabled bool, ratePerSecond float64, burst int, cleanupInterval time.Duration, maxInflight int) *TrafficController {
	controller := &TrafficController{
		enabled:         enabled && ratePerSecond > 0 && burst > 0,
		ratePerSecond:   ratePerSecond,
		burst:           float64(burst),
		cleanupInterval: cleanupInterval,
		maxInflight:     maxInflight,
		buckets:         make(map[string]*tokenBucket),
	}

	if maxInflight > 0 {
		controller.inflight = make(chan struct{}, maxInflight)
	}

	return controller
}

func (c *TrafficController) Wrap(next stdhttp.Handler) stdhttp.Handler {
	if (!c.enabled || c.ratePerSecond <= 0 || c.burst <= 0) && c.inflight == nil {
		return next
	}

	return stdhttp.HandlerFunc(func(w stdhttp.ResponseWriter, r *stdhttp.Request) {
		if shouldSkipTrafficControl(r.URL.Path) {
			next.ServeHTTP(w, r)
			return
		}

		if c.inflight != nil {
			select {
			case c.inflight <- struct{}{}:
				defer func() { <-c.inflight }()
			default:
				writeTrafficError(w, r, stdhttp.StatusServiceUnavailable, "GATEWAY_BUSY", "The gateway is temporarily saturated. Retry the request.")
				return
			}
		}

		if c.enabled {
			if !c.allow(clientKey(r), time.Now().UTC()) {
				writeTrafficError(w, r, stdhttp.StatusTooManyRequests, "RATE_LIMITED", "Too many requests. Retry later.")
				return
			}
		}

		next.ServeHTTP(w, r)
	})
}

func (c *TrafficController) allow(key string, now time.Time) bool {
	c.bucketsMu.Lock()
	defer c.bucketsMu.Unlock()

	c.cleanupLocked(now)
	bucket, ok := c.buckets[key]
	if !ok {
		bucket = &tokenBucket{
			tokens:     c.burst,
			lastRefill: now,
			lastSeen:   now,
		}
		c.buckets[key] = bucket
	}

	elapsedSeconds := now.Sub(bucket.lastRefill).Seconds()
	if elapsedSeconds > 0 {
		bucket.tokens += elapsedSeconds * c.ratePerSecond
		if bucket.tokens > c.burst {
			bucket.tokens = c.burst
		}
		bucket.lastRefill = now
	}

	bucket.lastSeen = now
	if bucket.tokens < 1 {
		return false
	}

	bucket.tokens--
	return true
}

func (c *TrafficController) cleanupLocked(now time.Time) {
	if c.cleanupInterval <= 0 {
		return
	}

	for key, bucket := range c.buckets {
		if now.Sub(bucket.lastSeen) > c.cleanupInterval {
			delete(c.buckets, key)
		}
	}
}

func shouldSkipTrafficControl(path string) bool {
	return path == "/health" || path == "/metrics" || path == "/docs" || strings.HasPrefix(path, "/docs/")
}

func clientKey(r *stdhttp.Request) string {
	forwardedFor := strings.TrimSpace(strings.Split(r.Header.Get("X-Forwarded-For"), ",")[0])
	if forwardedFor != "" {
		return forwardedFor
	}

	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil && host != "" {
		return host
	}

	if r.RemoteAddr != "" {
		return r.RemoteAddr
	}

	return "unknown"
}

func writeTrafficError(w stdhttp.ResponseWriter, r *stdhttp.Request, status int, code, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{
		"code":           code,
		"message":        message,
		"correlation_id": CorrelationIDFromContext(r.Context()),
	})
}
