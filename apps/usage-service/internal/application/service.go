package application

import (
	"errors"

	"github.com/lucas/cloud-tenants/apps/usage-service/internal/domain"
)

var ErrUnknownMetric = errors.New("unknown usage metric")

type Service struct{}

func NewService() *Service {
	return &Service{}
}

func (s *Service) Validate(metric domain.Metric, currentUsage, requestedIncrement int64, limits domain.PlanLimits) (domain.QuotaDecision, error) {
	limit, err := limitForMetric(metric, limits)
	if err != nil {
		return domain.QuotaDecision{}, err
	}

	nextUsage := currentUsage + requestedIncrement
	if limit >= 0 && nextUsage > limit {
		return domain.QuotaDecision{
			Allowed:      false,
			CurrentUsage: currentUsage,
			Limit:        limit,
			Reason:       "PLAN_LIMIT_EXCEEDED",
		}, nil
	}

	return domain.QuotaDecision{
		Allowed:      true,
		CurrentUsage: currentUsage,
		Limit:        limit,
	}, nil
}

func limitForMetric(metric domain.Metric, limits domain.PlanLimits) (int64, error) {
	switch metric {
	case domain.MetricMonthlyRequests:
		return limits.MonthlyRequests, nil
	case domain.MetricProjects:
		return limits.MaxProjects, nil
	case domain.MetricUsers:
		return limits.MaxUsers, nil
	default:
		return 0, ErrUnknownMetric
	}
}
