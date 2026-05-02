package infrastructure

import "context"

type CounterStore interface {
	Increment(ctx context.Context, tenantID string, metric string, amount int64) (int64, error)
	Get(ctx context.Context, tenantID string, metric string) (int64, error)
}
